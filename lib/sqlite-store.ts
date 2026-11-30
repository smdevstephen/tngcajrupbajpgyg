import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  DEFAULT_RECRUITING_TEMPLATES,
  TEMPLATE_SET_VERSION,
} from "@/data/default-recruiting-templates";
import {
  readAccountIdentity,
  type DeliveryMethod,
  type GmailAccount,
  type SendingState,
  type SentDetails,
  type SmtpAccount,
} from "@/lib/sending-storage";
import type { EmailTemplate, TemplateStep } from "@/lib/types/email-template";

const dbPath =
  process.env.SQLITE_PATH || path.join(process.cwd(), "data", "email-sender-bot.sqlite");

type SqlValue = string | number | null;

type Statement = {
  run(...params: SqlValue[]): void;
  all(...params: SqlValue[]): Record<string, SqlValue>[];
  get(...params: SqlValue[]): Record<string, SqlValue> | undefined;
};

type SqliteDatabase = {
  exec(sql: string): void;
  prepare(sql: string): Statement;
};

const globalStore = globalThis as { emailSenderDb?: SqliteDatabase };

function openDatabase(): SqliteDatabase {
  if (globalStore.emailSenderDb) {
    ensureMailColumns(globalStore.emailSenderDb);
    ensureSentDetailColumns(globalStore.emailSenderDb);
    ensureDeclinedColumns(globalStore.emailSenderDb);
    seedIfNeeded(globalStore.emailSenderDb);
    return globalStore.emailSenderDb;
  }
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath) as unknown as SqliteDatabase;
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY,
      step INTEGER NOT NULL,
      name TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      placeholders TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      position INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      recruiter_name TEXT NOT NULL DEFAULT '',
      company_name TEXT NOT NULL DEFAULT '',
      sender_email TEXT NOT NULL DEFAULT '',
      application_url TEXT NOT NULL DEFAULT '',
      schedule_candidate_id TEXT NOT NULL DEFAULT '',
      schedule_call_link TEXT NOT NULL DEFAULT '',
      schedule_date TEXT NOT NULL DEFAULT '',
      schedule_time TEXT NOT NULL DEFAULT '',
      schedule_timezone TEXT NOT NULL DEFAULT 'UTC',
      pm_hire_id TEXT NOT NULL DEFAULT '',
      pm_name TEXT NOT NULL DEFAULT '',
      pm_email TEXT NOT NULL DEFAULT '',
      pm_call_link TEXT NOT NULL DEFAULT '',
      pm_date TEXT NOT NULL DEFAULT '',
      pm_time TEXT NOT NULL DEFAULT '',
      pm_timezone TEXT NOT NULL DEFAULT 'UTC',
      delivery TEXT NOT NULL DEFAULT 'none',
      gmail_address TEXT NOT NULL DEFAULT '',
      gmail_app_password TEXT NOT NULL DEFAULT '',
      gmail_accounts TEXT NOT NULL DEFAULT '[]',
      gmail_account_id TEXT NOT NULL DEFAULT '',
      smtp_host TEXT NOT NULL DEFAULT '',
      smtp_port TEXT NOT NULL DEFAULT '587',
      smtp_user TEXT NOT NULL DEFAULT '',
      smtp_password TEXT NOT NULL DEFAULT '',
      smtp_secure INTEGER NOT NULL DEFAULT 0,
      smtp_accounts TEXT NOT NULL DEFAULT '[]',
      smtp_account_id TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS prospects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL,
      sent_at TEXT,
      template_id TEXT,
      sent_subject TEXT,
      sent_body TEXT,
      sent_details TEXT,
      declined INTEGER NOT NULL DEFAULT 0,
      decline_note TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS applicants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL,
      source_id TEXT NOT NULL DEFAULT '',
      sent_at TEXT,
      template_id TEXT,
      sent_subject TEXT,
      sent_body TEXT,
      sent_details TEXT,
      declined INTEGER NOT NULL DEFAULT 0,
      decline_note TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS candidates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL,
      sent_at TEXT,
      template_id TEXT,
      sent_subject TEXT,
      sent_body TEXT,
      sent_details TEXT,
      declined INTEGER NOT NULL DEFAULT 0,
      decline_note TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hires (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL,
      sent_at TEXT,
      template_id TEXT,
      sent_subject TEXT,
      sent_body TEXT,
      sent_details TEXT,
      declined INTEGER NOT NULL DEFAULT 0,
      decline_note TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL
    );
  `);
  globalStore.emailSenderDb = db;
  ensureMailColumns(db);
  ensureSentDetailColumns(db);
  ensureDeclinedColumns(db);
  seedIfNeeded(db);
  return db;
}

function ensureSentDetailColumns(db: SqliteDatabase) {
  for (const table of ["prospects", "applicants", "candidates", "hires"]) {
    const present = new Set(
      db.prepare(`PRAGMA table_info(${table})`).all().map((row) => text(row.name)),
    );
    if (!present.has("sent_details")) db.exec(`ALTER TABLE ${table} ADD COLUMN sent_details TEXT`);
  }
}

function ensureDeclinedColumns(db: SqliteDatabase) {
  for (const table of ["prospects", "applicants", "candidates", "hires"]) {
    const present = new Set(
      db.prepare(`PRAGMA table_info(${table})`).all().map((row) => text(row.name)),
    );
    if (!present.has("declined")) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN declined INTEGER NOT NULL DEFAULT 0`);
    }
    if (!present.has("decline_note")) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN decline_note TEXT NOT NULL DEFAULT ''`);
    }
  }
}

function ensureMailColumns(db: SqliteDatabase) {
  const present = new Set(
    db.prepare("PRAGMA table_info(settings)").all().map((row) => text(row.name)),
  );
  const columns: [string, string][] = [
    ["delivery", "TEXT NOT NULL DEFAULT 'none'"],
    ["gmail_address", "TEXT NOT NULL DEFAULT ''"],
    ["gmail_app_password", "TEXT NOT NULL DEFAULT ''"],
    ["smtp_host", "TEXT NOT NULL DEFAULT ''"],
    ["smtp_port", "TEXT NOT NULL DEFAULT '587'"],
    ["smtp_user", "TEXT NOT NULL DEFAULT ''"],
    ["smtp_password", "TEXT NOT NULL DEFAULT ''"],
    ["smtp_secure", "INTEGER NOT NULL DEFAULT 0"],
    ["gmail_accounts", "TEXT NOT NULL DEFAULT '[]'"],
    ["gmail_account_id", "TEXT NOT NULL DEFAULT ''"],
    ["smtp_accounts", "TEXT NOT NULL DEFAULT '[]'"],
    ["smtp_account_id", "TEXT NOT NULL DEFAULT ''"],
  ];
  for (const [name, definition] of columns) {
    if (!present.has(name)) db.exec(`ALTER TABLE settings ADD COLUMN ${name} ${definition}`);
  }
}

function asDelivery(value: SqlValue | undefined): DeliveryMethod {
  return value === "smtp" ? "smtp" : "gmail";
}

function seedIfNeeded(db: SqliteDatabase) {
  const version = db.prepare("SELECT value FROM meta WHERE key = 'template_version'").get();
  if (version?.value === TEMPLATE_SET_VERSION) return;
  writeTemplates(DEFAULT_RECRUITING_TEMPLATES, db);
}

function text(value: SqlValue | undefined): string {
  return typeof value === "string" ? value : "";
}

function nullable(value: SqlValue | undefined): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asStep(value: SqlValue | undefined): TemplateStep {
  const step = typeof value === "number" ? value : Number(value);
  if (step === 2 || step === 3 || step === 4) return step;
  return 1;
}

function readTemplates(db: SqliteDatabase): EmailTemplate[] {
  const rows = db
    .prepare(
      `SELECT id, step, name, subject, body, category, description, placeholders, is_default, updated_at
       FROM templates ORDER BY position ASC`,
    )
    .all();
  return rows.map((row) => ({
    id: text(row.id),
    step: asStep(row.step),
    name: text(row.name),
    subject: text(row.subject),
    body: text(row.body),
    category: text(row.category),
    description: text(row.description),
    placeholders: parsePlaceholders(row.placeholders),
    isDefault: row.is_default === 1,
    updatedAt: text(row.updated_at),
  }));
}

function parsePlaceholders(value: SqlValue | undefined): string[] {
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function parseSentDetails(value: unknown): SentDetails | null {
  const source = typeof value === "string" ? parseJsonObject(value) : value;
  if (!source || typeof source !== "object") return null;
  const row = source as Record<string, unknown>;
  const details: SentDetails = {
    recruiterName: stringField(row.recruiterName),
    companyName: stringField(row.companyName),
    senderEmail: stringField(row.senderEmail),
  };
  if (typeof row.applicationUrl === "string") details.applicationUrl = row.applicationUrl;
  if (typeof row.callLink === "string") details.callLink = row.callLink;
  if (typeof row.pmName === "string") details.pmName = row.pmName;
  if (typeof row.pmEmail === "string") details.pmEmail = row.pmEmail;
  if (!details.recruiterName && !details.companyName && !details.senderEmail && !details.applicationUrl && !details.callLink && !details.pmName && !details.pmEmail) {
    return null;
  }
  return details;
}

function parseJsonObject(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function readPeople(
  db: SqliteDatabase,
  table: "prospects" | "candidates" | "hires",
) {
  return db
    .prepare(
      `SELECT id, name, email, sent_at, template_id, sent_subject, sent_body, sent_details, declined, decline_note
       FROM ${table} ORDER BY position ASC`,
    )
    .all()
    .map((row) => ({
      id: text(row.id),
      name: text(row.name),
      email: text(row.email),
      sentAt: nullable(row.sent_at),
      templateId: nullable(row.template_id),
      sentSubject: nullable(row.sent_subject),
      sentBody: nullable(row.sent_body),
      sentDetails: parseSentDetails(row.sent_details),
      declined: row.declined === 1,
      declineNote: text(row.decline_note),
    }));
}

function readApplicants(db: SqliteDatabase) {
  return db
    .prepare(
      `SELECT id, name, email, source_id, sent_at, template_id, sent_subject, sent_body, sent_details, declined, decline_note
       FROM applicants ORDER BY position ASC`,
    )
    .all()
    .map((row) => ({
      id: text(row.id),
      name: text(row.name),
      email: text(row.email),
      sourceId: text(row.source_id),
      sentAt: nullable(row.sent_at),
      templateId: nullable(row.template_id),
      sentSubject: nullable(row.sent_subject),
      sentBody: nullable(row.sent_body),
      sentDetails: parseSentDetails(row.sent_details),
      declined: row.declined === 1,
      declineNote: text(row.decline_note),
    }));
}

function parseAccountJson(value: SqlValue | undefined): unknown[] {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function chosenAccountId(preferred: string, accounts: { id: string }[]): string {
  if (accounts.some((account) => account.id === preferred)) return preferred;
  return accounts[0]?.id ?? "";
}

function readGmailAccounts(settings: Record<string, SqlValue> | undefined): GmailAccount[] {
  const accounts = parseAccountJson(settings?.gmail_accounts).flatMap((item) => {
    const row = item && typeof item === "object" ? (item as Record<string, unknown>) : null;
    if (!row) return [];
    const id = typeof row.id === "string" ? row.id : "";
    const address = typeof row.address === "string" ? row.address.trim() : "";
    const appPassword = typeof row.appPassword === "string" ? row.appPassword.replace(/\s+/g, "") : "";
    if (!id || !address.includes("@") || !appPassword) return [];
    return [{ id, address, appPassword, verified: row.verified === true, ...readAccountIdentity(row) }];
  });
  if (accounts.length > 0) return accounts;
  const address = text(settings?.gmail_address).trim();
  const appPassword = text(settings?.gmail_app_password).replace(/\s+/g, "");
  if (address.includes("@") && appPassword) {
    return [{ id: "gmail-saved", address, appPassword, verified: false, ...readAccountIdentity({}) }];
  }
  return [];
}

function readSmtpAccounts(settings: Record<string, SqlValue> | undefined): SmtpAccount[] {
  const accounts = parseAccountJson(settings?.smtp_accounts).flatMap((item) => {
    const row = item && typeof item === "object" ? (item as Record<string, unknown>) : null;
    if (!row) return [];
    const id = typeof row.id === "string" ? row.id : "";
    const host = typeof row.host === "string" ? row.host.trim() : "";
    const user = typeof row.user === "string" ? row.user.trim() : "";
    const password = typeof row.password === "string" ? row.password : "";
    const port = typeof row.port === "string" && row.port.trim() ? row.port.trim() : "587";
    if (!id || !host || !user || !password) return [];
    return [{ id, host, port, user, password, secure: row.secure === true, verified: row.verified === true, ...readAccountIdentity(row) }];
  });
  if (accounts.length > 0) return accounts;
  const host = text(settings?.smtp_host).trim();
  const user = text(settings?.smtp_user).trim();
  const password = text(settings?.smtp_password);
  if (host && user && password) {
    return [
      {
        id: "smtp-saved",
        host,
        port: text(settings?.smtp_port) || "587",
        user,
        password,
        secure: settings?.smtp_secure === 1,
        verified: false,
        ...readAccountIdentity({}),
      },
    ];
  }
  return [];
}

export function exportDatabase(): Buffer {
  const db = openDatabase();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sqlite-export-"));
  const target = path.join(dir, "export.sqlite");
  try {
    db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
    return fs.readFileSync(target);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const BACKGROUND_SEND_KEY = "background_send";

export function readBackgroundSend(): unknown {
  const db = openDatabase();
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(BACKGROUND_SEND_KEY) as { value?: string } | undefined;
  if (!row?.value) return null;
  try {
    return JSON.parse(row.value) as unknown;
  } catch {
    return null;
  }
}

export function writeBackgroundSend(value: unknown): void {
  const db = openDatabase();
  if (value == null) {
    db.prepare("DELETE FROM meta WHERE key = ?").run(BACKGROUND_SEND_KEY);
    return;
  }
  db.prepare(
    `INSERT INTO meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(BACKGROUND_SEND_KEY, JSON.stringify(value));
}

export function readState(): { templates: EmailTemplate[]; sending: SendingState } {
  const db = openDatabase();
  const settings = db.prepare("SELECT * FROM settings WHERE id = 1").get();
  const gmailAccounts = readGmailAccounts(settings);
  const smtpAccounts = readSmtpAccounts(settings);
  const gmailAccountId = chosenAccountId(text(settings?.gmail_account_id), gmailAccounts);
  const smtpAccountId = chosenAccountId(text(settings?.smtp_account_id), smtpAccounts);
  const gmail = gmailAccounts.find((account) => account.id === gmailAccountId);
  const smtp = smtpAccounts.find((account) => account.id === smtpAccountId);
  return {
    templates: readTemplates(db),
    sending: {
      recruiterName: text(settings?.recruiter_name),
      companyName: text(settings?.company_name),
      senderEmail: text(settings?.sender_email),
      delivery: asDelivery(settings?.delivery),
      gmailAccounts,
      gmailAccountId,
      gmailAddress: gmail?.address ?? "",
      gmailAppPassword: gmail?.appPassword ?? "",
      smtpAccounts,
      smtpAccountId,
      smtpHost: smtp?.host ?? "",
      smtpPort: smtp?.port || "587",
      smtpUser: smtp?.user ?? "",
      smtpPassword: smtp?.password ?? "",
      smtpSecure: Boolean(smtp?.secure),
      applicationUrl: text(settings?.application_url),
      schedule: {
        candidateId: text(settings?.schedule_candidate_id),
        callLink: text(settings?.schedule_call_link),
        date: text(settings?.schedule_date),
        time: text(settings?.schedule_time),
        timezone: text(settings?.schedule_timezone) || "UTC",
      },
      prospects: readPeople(db, "prospects"),
      applicants: readApplicants(db),
      candidates: readPeople(db, "candidates"),
      hires: readPeople(db, "hires"),
      pmCall: {
        hireId: text(settings?.pm_hire_id),
        pmName: text(settings?.pm_name),
        pmEmail: text(settings?.pm_email),
        callLink: text(settings?.pm_call_link),
        date: text(settings?.pm_date),
        time: text(settings?.pm_time),
        timezone: text(settings?.pm_timezone) || "UTC",
      },
    },
  };
}

function stringField(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function personField(value: unknown) {
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    id: stringField(row.id),
    name: stringField(row.name),
    email: stringField(row.email),
    sentAt: stringField(row.sentAt) || null,
    templateId: stringField(row.templateId) || null,
    sentSubject: stringField(row.sentSubject) || null,
    sentBody: stringField(row.sentBody) || null,
    sentDetails: parseSentDetails(row.sentDetails),
    declined: row.declined === true || row.declined === 1,
    declineNote: stringField(row.declineNote),
  };
}

function sentDetailsValue(details: SentDetails | null): string | null {
  return details ? JSON.stringify(details) : null;
}

function gmailAccountsFromState(state: SendingState): GmailAccount[] {
  if (!Array.isArray(state.gmailAccounts)) {
    const address = stringField(state.gmailAddress).trim();
    const appPassword = stringField(state.gmailAppPassword).replace(/\s+/g, "");
    if (!address.includes("@") || !appPassword) return [];
    return [{ id: stringField(state.gmailAccountId) || "gmail-saved", address, appPassword, verified: false, ...readAccountIdentity({}) }];
  }
  const seen = new Set<string>();
  const accounts: GmailAccount[] = [];
  for (const item of state.gmailAccounts) {
    const row = item && typeof item === "object" ? item : ({} as GmailAccount);
    const id = stringField(row.id);
    const address = stringField(row.address).trim();
    const appPassword = stringField(row.appPassword).replace(/\s+/g, "");
    if (!id || seen.has(id) || !address.includes("@") || !appPassword) continue;
    seen.add(id);
    accounts.push({ id, address, appPassword, verified: row.verified === true, ...readAccountIdentity(row) });
  }
  return accounts;
}

function smtpAccountsFromState(state: SendingState): SmtpAccount[] {
  if (!Array.isArray(state.smtpAccounts)) {
    const host = stringField(state.smtpHost).trim();
    const user = stringField(state.smtpUser).trim();
    const password = stringField(state.smtpPassword);
    if (!host || !user || !password) return [];
    return [
      {
        id: stringField(state.smtpAccountId) || "smtp-saved",
        host,
        port: stringField(state.smtpPort) || "587",
        user,
        password,
        secure: Boolean(state.smtpSecure),
        verified: false,
        ...readAccountIdentity({}),
      },
    ];
  }
  const seen = new Set<string>();
  const accounts: SmtpAccount[] = [];
  for (const item of state.smtpAccounts) {
    const row = item && typeof item === "object" ? item : ({} as SmtpAccount);
    const id = stringField(row.id);
    const host = stringField(row.host).trim();
    const user = stringField(row.user).trim();
    const password = stringField(row.password);
    if (!id || seen.has(id) || !host || !user || !password) continue;
    seen.add(id);
    accounts.push({
      id,
      host,
      port: stringField(row.port) || "587",
      user,
      password,
      secure: Boolean(row.secure),
      verified: row.verified === true,
      ...readAccountIdentity(row),
    });
  }
  return accounts;
}

export function writeTemplates(templates: EmailTemplate[], existing?: SqliteDatabase) {
  const db = existing ?? openDatabase();
  const insert = db.prepare(
    `INSERT INTO templates (
      id, step, name, subject, body, category, description, placeholders, is_default, updated_at, position
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  db.exec("BEGIN");
  try {
    db.exec("DELETE FROM templates");
    templates.forEach((template, position) => {
      insert.run(
        template.id,
        template.step,
        template.name,
        template.subject,
        template.body,
        template.category,
        template.description,
        JSON.stringify(template.placeholders ?? []),
        template.isDefault ? 1 : 0,
        template.updatedAt,
        position,
      );
    });
    db.prepare(
      `INSERT INTO meta (key, value) VALUES ('template_version', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ).run(TEMPLATE_SET_VERSION);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function writeSending(input: SendingState) {
  const db = openDatabase();
  const state = input && typeof input === "object" ? input : ({} as SendingState);
  const schedule = state.schedule ?? {
    candidateId: "",
    callLink: "",
    date: "",
    time: "",
    timezone: "UTC",
  };
  const pmCall = state.pmCall ?? {
    hireId: "",
    pmName: "",
    pmEmail: "",
    callLink: "",
    date: "",
    time: "",
    timezone: "UTC",
  };
  const prospects = Array.isArray(state.prospects) ? state.prospects.map(personField) : [];
  const applicants = Array.isArray(state.applicants)
    ? state.applicants.map((item) => ({
        ...personField(item),
        sourceId: stringField((item as { sourceId?: unknown }).sourceId),
      }))
    : [];
  const candidates = Array.isArray(state.candidates) ? state.candidates.map(personField) : [];
  const hires = Array.isArray(state.hires) ? state.hires.map(personField) : [];
  const gmailAccounts = gmailAccountsFromState(state);
  const smtpAccounts = smtpAccountsFromState(state);
  const gmailAccountId = chosenAccountId(stringField(state.gmailAccountId), gmailAccounts);
  const smtpAccountId = chosenAccountId(stringField(state.smtpAccountId), smtpAccounts);
  const gmail = gmailAccounts.find((account) => account.id === gmailAccountId);
  const smtp = smtpAccounts.find((account) => account.id === smtpAccountId);

  const insertPerson = (table: "prospects" | "candidates" | "hires") =>
    db.prepare(
      `INSERT INTO ${table} (
        id, name, email, sent_at, template_id, sent_subject, sent_body, sent_details, declined, decline_note, position
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO settings (
        id, recruiter_name, company_name, sender_email, application_url,
        schedule_candidate_id, schedule_call_link, schedule_date, schedule_time, schedule_timezone,
        pm_hire_id, pm_name, pm_email, pm_call_link, pm_date, pm_time, pm_timezone,
        delivery, gmail_address, gmail_app_password, smtp_host, smtp_port, smtp_user, smtp_password, smtp_secure,
        gmail_accounts, gmail_account_id, smtp_accounts, smtp_account_id
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        recruiter_name = excluded.recruiter_name,
        company_name = excluded.company_name,
        sender_email = excluded.sender_email,
        application_url = excluded.application_url,
        schedule_candidate_id = excluded.schedule_candidate_id,
        schedule_call_link = excluded.schedule_call_link,
        schedule_date = excluded.schedule_date,
        schedule_time = excluded.schedule_time,
        schedule_timezone = excluded.schedule_timezone,
        pm_hire_id = excluded.pm_hire_id,
        pm_name = excluded.pm_name,
        pm_email = excluded.pm_email,
        pm_call_link = excluded.pm_call_link,
        pm_date = excluded.pm_date,
        pm_time = excluded.pm_time,
        pm_timezone = excluded.pm_timezone,
        delivery = excluded.delivery,
        gmail_address = excluded.gmail_address,
        gmail_app_password = excluded.gmail_app_password,
        smtp_host = excluded.smtp_host,
        smtp_port = excluded.smtp_port,
        smtp_user = excluded.smtp_user,
        smtp_password = excluded.smtp_password,
        smtp_secure = excluded.smtp_secure,
        gmail_accounts = excluded.gmail_accounts,
        gmail_account_id = excluded.gmail_account_id,
        smtp_accounts = excluded.smtp_accounts,
        smtp_account_id = excluded.smtp_account_id`,
    ).run(
      stringField(state.recruiterName),
      stringField(state.companyName),
      stringField(state.senderEmail),
      stringField(state.applicationUrl),
      stringField(schedule.candidateId),
      stringField(schedule.callLink),
      stringField(schedule.date),
      stringField(schedule.time),
      stringField(schedule.timezone) || "UTC",
      stringField(pmCall.hireId),
      stringField(pmCall.pmName),
      stringField(pmCall.pmEmail),
      stringField(pmCall.callLink),
      stringField(pmCall.date),
      stringField(pmCall.time),
      stringField(pmCall.timezone) || "UTC",
      state.delivery === "smtp" ? "smtp" : "gmail",
      gmail?.address ?? "",
      gmail?.appPassword ?? "",
      smtp?.host ?? "",
      smtp?.port || "587",
      smtp?.user ?? "",
      smtp?.password ?? "",
      smtp?.secure ? 1 : 0,
      JSON.stringify(gmailAccounts),
      gmailAccountId,
      JSON.stringify(smtpAccounts),
      smtpAccountId,
    );

    db.exec("DELETE FROM prospects");
    db.exec("DELETE FROM applicants");
    db.exec("DELETE FROM candidates");
    db.exec("DELETE FROM hires");

    const insertProspect = insertPerson("prospects");
    const insertCandidate = insertPerson("candidates");
    const insertHire = insertPerson("hires");
    const insertApplicant = db.prepare(
      `INSERT INTO applicants (
        id, name, email, source_id, sent_at, template_id, sent_subject, sent_body, sent_details, declined, decline_note, position
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    prospects.forEach((person, position) => {
      if (!person.id || !person.email) return;
      insertProspect.run(
        person.id,
        person.name,
        person.email,
        person.sentAt,
        person.templateId,
        person.sentSubject,
        person.sentBody,
        sentDetailsValue(person.sentDetails),
        person.declined ? 1 : 0,
        person.declineNote,
        position,
      );
    });
    applicants.forEach((person, position) => {
      if (!person.id || !person.email) return;
      insertApplicant.run(
        person.id,
        person.name,
        person.email,
        person.sourceId,
        person.sentAt,
        person.templateId,
        person.sentSubject,
        person.sentBody,
        sentDetailsValue(person.sentDetails),
        person.declined ? 1 : 0,
        person.declineNote,
        position,
      );
    });
    candidates.forEach((person, position) => {
      if (!person.id || !person.email) return;
      insertCandidate.run(
        person.id,
        person.name,
        person.email,
        person.sentAt,
        person.templateId,
        person.sentSubject,
        person.sentBody,
        sentDetailsValue(person.sentDetails),
        person.declined ? 1 : 0,
        person.declineNote,
        position,
      );
    });
    hires.forEach((person, position) => {
      if (!person.id || !person.email) return;
      insertHire.run(
        person.id,
        person.name,
        person.email,
        person.sentAt,
        person.templateId,
        person.sentSubject,
        person.sentBody,
        sentDetailsValue(person.sentDetails),
        person.declined ? 1 : 0,
        person.declineNote,
        position,
      );
    });
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
