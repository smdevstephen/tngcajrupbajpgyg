import { whenPersisted } from "@/lib/client-sync";
import { randomSendGapMs } from "@/lib/send-interval";
import {
  getSendingSnapshot,
  saveSending,
  type SendingState,
  type SentDetails,
} from "@/lib/sending-storage";

export type SendListKey = "prospects" | "applicants" | "candidates" | "hires";

const STEP_LABEL: Record<SendListKey, string> = {
  prospects: "Recruiting emails",
  applicants: "Application link",
  candidates: "Schedule calls",
  hires: "Project manager call",
};

export type BackgroundDelivery = {
  delivery: "gmail" | "smtp";
  gmailAddress: string;
  gmailAppPassword: string;
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPassword: string;
  smtpSecure: boolean;
};

type MailPatch = {
  sentAt: string;
  templateId: string | null;
  sentSubject: string | null;
  sentBody: string | null;
  sentDetails: SentDetails | null;
};

export type BackgroundMessage = {
  id: string;
  to: string;
  subject: string;
  text: string;
  patch: MailPatch;
};

export type BackgroundItemStatus = "queued" | "waiting" | "sending" | "sent" | "failed" | "skipped" | "stopped";

export type BackgroundSendItem = {
  key: string;
  batchId: string;
  id: string;
  list: SendListKey;
  email: string;
  step: string;
  delivery: "gmail" | "smtp";
  account: string;
  recruiterName: string;
  companyName: string;
  pmName: string;
  status: BackgroundItemStatus;
  error: string;
};

export type BackgroundSendJob = {
  phase: "sending" | "waiting" | "paused" | "done";
  paused: boolean;
  pausedAt: number;
  waitUntil: number | null;
  done: number;
  total: number;
  email: string;
  delivery: "gmail" | "smtp";
  account: string;
  recruiterName: string;
  companyName: string;
  pmName: string;
  notice: string;
  finishedAt: number;
  items: BackgroundSendItem[];
};

type StartInput = {
  list: SendListKey;
  delivery: BackgroundDelivery;
  account: string;
  recruiterName: string;
  companyName: string;
  pmName: string;
  senderPatch: Partial<SendingState>;
  messages: BackgroundMessage[];
};

type Work = {
  key: string;
  batchId: string;
  list: SendListKey;
  step: string;
  delivery: BackgroundDelivery;
  account: string;
  recruiterName: string;
  companyName: string;
  pmName: string;
  senderPatch: Partial<SendingState>;
  message: BackgroundMessage;
  status: BackgroundItemStatus;
  error: string;
};

const QUEUE_KEY = "email-sender-bot:background-send";
const ITEM_STATUSES = new Set<BackgroundItemStatus>([
  "queued",
  "waiting",
  "sending",
  "sent",
  "failed",
  "skipped",
  "stopped",
]);

const listeners = new Set<() => void>();
const EMPTY_JOB = null;
const OPEN_STATUSES = new Set<BackgroundItemStatus>(["queued", "waiting", "sending"]);
let hydrating = false;
let works: Work[] = [];
let job: BackgroundSendJob | null = EMPTY_JOB;
let running = false;
let paused = false;
let pausedAt = 0;
let phase: BackgroundSendJob["phase"] = "sending";
let waitUntil: number | null = null;
let notice = "";
let finishedAt = 0;
let runId = 0;
const appliedBatches = new Set<string>();

function notify() {
  listeners.forEach((listener) => listener());
}

export function subscribeBackgroundSend(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function getBackgroundSendSnapshot(): BackgroundSendJob | null {
  return job;
}

export function getBackgroundSendServerSnapshot(): BackgroundSendJob | null {
  return EMPTY_JOB;
}

function itemView(work: Work): BackgroundSendItem {
  return {
    key: work.key,
    batchId: work.batchId,
    id: work.message.id,
    list: work.list,
    email: work.message.to,
    step: work.step,
    delivery: work.delivery.delivery,
    account: work.account,
    recruiterName: work.recruiterName,
    companyName: work.companyName,
    pmName: work.pmName,
    status: work.status,
    error: work.error,
  };
}

type StoredQueue = {
  paused: boolean;
  phase: BackgroundSendJob["phase"];
  notice: string;
  finishedAt: number;
  works: Work[];
};

function queuePayload(): StoredQueue | null {
  if (works.length === 0) return null;
  return { paused, phase, notice, finishedAt, works };
}

function saveQueue() {
  if (hydrating || typeof window === "undefined") return;
  const payload = queuePayload();
  try {
    if (payload) window.localStorage.setItem(QUEUE_KEY, JSON.stringify(payload));
    else window.localStorage.removeItem(QUEUE_KEY);
  } catch {
    // The browser refused the local copy. The server copy still records the queue.
  }
  void fetch("/api/background-send", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ backgroundSend: payload }),
  }).catch(() => {});
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function readStoredQueue(value: unknown): StoredQueue | null {
  if (!isRecord(value) || !Array.isArray(value.works)) return null;
  const works = value.works.filter((item): item is Work => {
    if (!isRecord(item) || !isRecord(item.message) || !isRecord(item.delivery)) return false;
    return (
      typeof item.key === "string" &&
      typeof item.batchId === "string" &&
      typeof item.message.to === "string" &&
      typeof item.status === "string" &&
      ITEM_STATUSES.has(item.status as BackgroundItemStatus)
    );
  });
  if (works.length === 0) return null;
  const phase = value.phase;
  return {
    paused: value.paused === true,
    phase: phase === "sending" || phase === "waiting" || phase === "paused" || phase === "done" ? phase : "done",
    notice: typeof value.notice === "string" ? value.notice : "",
    finishedAt: typeof value.finishedAt === "number" ? value.finishedAt : 0,
    works,
  };
}

function applyStoredQueue(value: unknown) {
  const stored = readStoredQueue(value);
  if (!stored || works.length > 0) return;
  works = stored.works.map((work) =>
    work.status === "waiting" || work.status === "sending" ? { ...work, status: "queued" } : work,
  );
  const open = works.some((work) => work.status === "queued");
  notice = stored.notice;
  finishedAt = stored.finishedAt;
  waitUntil = null;
  if (open) {
    paused = true;
    pausedAt = Date.now();
    phase = "paused";
  } else {
    paused = false;
    pausedAt = 0;
    phase = "done";
  }
  refresh();
}

function bootBackgroundSend() {
  if (typeof window === "undefined") return;
  hydrating = true;
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (raw) applyStoredQueue(JSON.parse(raw) as unknown);
  } catch {
    window.localStorage.removeItem(QUEUE_KEY);
  }
  hydrating = false;
  if (works.length > 0) {
    saveQueue();
    return;
  }
  void fetch("/api/background-send")
    .then(async (response) => {
      if (!response.ok || works.length > 0) return;
      const body = (await response.json()) as { backgroundSend?: unknown };
      hydrating = true;
      applyStoredQueue(body.backgroundSend);
      hydrating = false;
    })
    .catch(() => {});
}

function refresh() {
  if (works.length === 0) {
    job = null;
    notify();
    saveQueue();
    return;
  }
  const current =
    works.find((work) => work.status === "sending" || work.status === "waiting") ??
    [...works].reverse().find((work) => work.status !== "queued") ??
    works[0];
  const done = works.filter((work) => !OPEN_STATUSES.has(work.status)).length;
  job = {
    phase,
    paused,
    pausedAt,
    waitUntil,
    done,
    total: works.length,
    email: current?.message.to ?? "",
    delivery: current?.delivery.delivery ?? "gmail",
    account: current?.account ?? "",
    recruiterName: current?.recruiterName ?? "",
    companyName: current?.companyName ?? "",
    pmName: current?.pmName ?? "",
    notice,
    finishedAt,
    items: works.map(itemView),
  };
  notify();
  saveQueue();
}

function countLabel(count: number) {
  return `${count} address${count === 1 ? "" : "es"}`;
}

function summarize() {
  const sent = works.filter((work) => work.status === "sent");
  const failed = works.filter((work) => work.status === "failed");
  if (sent.length === 0 && failed.length === 0) {
    return works.some((work) => work.status === "stopped") ? "Send stopped." : "Nothing was sent.";
  }
  const kinds = new Set(sent.map((work) => work.delivery.delivery));
  const via = kinds.size === 1 ? (kinds.has("gmail") ? "Gmail" : "SMTP") : "";
  const sentText = via ? `Sent ${countLabel(sent.length)} through ${via}.` : `Sent ${countLabel(sent.length)}.`;
  if (failed.length === 0) return sentText;
  return `${sentText} ${failed.length} failed: ${failed[0]?.error || "The server refused the message."}`;
}

function conclude() {
  notice = summarize();
  phase = "done";
  paused = false;
  pausedAt = 0;
  waitUntil = null;
  finishedAt = Date.now();
  refresh();
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function readSendResponse(response: Response) {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("ndjson")) {
    const payload = (await response.json()) as { error?: string };
    throw new Error(payload.error || "Could not send email.");
  }
  if (!response.body) throw new Error("Could not send email.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: { sentIds: string[]; failed: { id: string; error: string }[] } | null = null;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line) as {
        type?: string;
        error?: string;
        sentIds?: string[];
        failed?: { id: string; error: string }[];
      };
      if (event.type === "error") throw new Error(event.error || "Could not send email.");
      if (event.type === "done") result = { sentIds: event.sentIds ?? [], failed: event.failed ?? [] };
    }
  }
  if (!result) throw new Error("Could not send email.");
  return result;
}

async function postOne(details: BackgroundDelivery, message: BackgroundMessage) {
  const response = await fetch("/api/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      delivery: details.delivery,
      from: details.delivery === "gmail" ? details.gmailAddress : details.smtpUser,
      gmailAddress: details.gmailAddress,
      gmailAppPassword: details.gmailAppPassword,
      smtpHost: details.smtpHost,
      smtpPort: Number(details.smtpPort) || 587,
      smtpUser: details.smtpUser,
      smtpPassword: details.smtpPassword,
      smtpSecure: details.smtpSecure,
      messages: [{ id: message.id, to: message.to, subject: message.subject, text: message.text }],
    }),
  });
  return readSendResponse(response);
}

function personStillQueued(list: SendListKey, id: string) {
  const person = getSendingSnapshot()[list].find((item) => item.id === id);
  return Boolean(person && !person.sentAt && !person.declined);
}

function rememberSent(work: Work) {
  const latest = getSendingSnapshot();
  const people = latest[work.list].map((person) =>
    person.id === work.message.id ? { ...person, ...work.message.patch } : person,
  );
  const senderPatch = appliedBatches.has(work.batchId) ? null : work.senderPatch;
  appliedBatches.add(work.batchId);
  saveSending({
    ...latest,
    ...(senderPatch ?? {}),
    [work.list]: people,
  });
}

function workKey(list: SendListKey, id: string) {
  return `${list}:${id}`;
}

export function startBackgroundSend(input: StartInput): void {
  if (input.messages.length === 0) throw new Error("Nothing to send.");
  const open = new Set(
    works.filter((work) => OPEN_STATUSES.has(work.status)).map((work) => work.key),
  );
  const batchId = crypto.randomUUID();
  const added: Work[] = [];
  for (const message of input.messages) {
    const key = workKey(input.list, message.id);
    if (open.has(key)) continue;
    added.push({
      key,
      batchId,
      list: input.list,
      step: STEP_LABEL[input.list],
      delivery: input.delivery,
      account: input.account,
      recruiterName: input.recruiterName,
      companyName: input.companyName,
      pmName: input.pmName,
      senderPatch: input.senderPatch,
      message,
      status: "queued",
      error: "",
    });
    open.add(key);
  }
  if (added.length === 0) throw new Error("Those addresses are already in the send.");
  works = [...works, ...added];
  if (phase === "done") {
    notice = "";
    phase = "sending";
  }
  refresh();
  void pump();
}

export function pauseBackgroundSend(): void {
  if (paused || works.length === 0) return;
  if (!works.some((work) => work.status === "queued" || work.status === "waiting")) return;
  paused = true;
  pausedAt = Date.now();
  phase = "paused";
  refresh();
}

export function resumeBackgroundSend(): void {
  if (!paused) return;
  const held = Date.now() - pausedAt;
  paused = false;
  pausedAt = 0;
  if (waitUntil) waitUntil += held;
  if (works.some((work) => work.status === "waiting")) phase = "waiting";
  else if (works.some((work) => OPEN_STATUSES.has(work.status))) phase = "sending";
  else phase = "done";
  refresh();
  void pump();
}

export function clearBackgroundSend(): void {
  runId += 1;
  paused = false;
  pausedAt = 0;
  works = [];
  appliedBatches.clear();
  phase = "sending";
  waitUntil = null;
  notice = "";
  finishedAt = 0;
  job = null;
  notify();
  saveQueue();
}

export function stopBackgroundSend(key?: string): void {
  stopMatching((work) => (key ? work.key === key : true));
}

export function stopBackgroundBatch(batchId: string): void {
  stopMatching((work) => work.batchId === batchId);
}

function stopMatching(match: (work: Work) => boolean) {
  let changed = false;
  for (const work of works) {
    if (!match(work)) continue;
    if (work.status !== "queued" && work.status !== "waiting") continue;
    work.status = "stopped";
    changed = true;
  }
  if (!changed) return;
  works = works.filter((work) => work.status !== "stopped");
  if (!works.some((work) => OPEN_STATUSES.has(work.status))) {
    paused = false;
    pausedAt = 0;
    waitUntil = null;
    if (works.length > 0) {
      notice = summarize();
      phase = "done";
      finishedAt = Date.now();
    }
  }
  refresh();
}

// Statuses can change while pump() awaits (see stopMatching), so read through a
// function to avoid TypeScript's stale narrowing of work.status.
function statusOf(work: Work): BackgroundItemStatus {
  return work.status;
}

async function pump() {
  if (running) return;
  running = true;
  const run = runId;
  let attempted = works.some((work) => work.status === "sent" || work.status === "failed");
  try {
    while (run === runId) {
      if (paused) {
        phase = "paused";
        refresh();
        while (paused && run === runId) await sleep(250);
        if (run !== runId) break;
      }
      const next = works.find((work) => work.status === "queued");
      if (!next) break;
      await whenPersisted();
      if (run !== runId) break;
      if (paused) continue;
      if (next.status !== "queued") continue;
      if (!personStillQueued(next.list, next.message.id)) {
        next.status = "skipped";
        refresh();
        continue;
      }
      if (attempted) {
        let until = Date.now() + randomSendGapMs();
        next.status = "waiting";
        phase = "waiting";
        waitUntil = until;
        refresh();
        while (Date.now() < until) {
          if (run !== runId) break;
          if (next.status !== "waiting") break;
          if (!personStillQueued(next.list, next.message.id)) break;
          if (paused) {
            phase = "paused";
            refresh();
            while (paused && run === runId && next.status === "waiting") await sleep(250);
            if (run !== runId || next.status !== "waiting") break;
            until = waitUntil ?? until;
            phase = "waiting";
            refresh();
            continue;
          }
          await sleep(Math.min(250, until - Date.now()));
        }
        if (run !== runId) break;
        waitUntil = null;
        if (statusOf(next) === "stopped") {
          if (!paused && works.some((work) => OPEN_STATUSES.has(work.status))) phase = "sending";
          refresh();
          continue;
        }
        if (!personStillQueued(next.list, next.message.id)) {
          next.status = "skipped";
          phase = "sending";
          refresh();
          continue;
        }
      }
      while (paused && run === runId && (next.status === "queued" || next.status === "waiting")) await sleep(250);
      if (run !== runId) break;
      if (next.status !== "queued" && next.status !== "waiting") continue;
      next.status = "sending";
      phase = "sending";
      waitUntil = null;
      refresh();
      try {
        const payload = await postOne(next.delivery, next.message);
        if (run !== runId || !works.includes(next)) break;
        if (payload.sentIds.includes(next.message.id)) {
          next.status = "sent";
          next.error = "";
          rememberSent(next);
        } else {
          next.status = "failed";
          next.error =
            payload.failed.find((item) => item.id === next.message.id)?.error ||
            payload.failed[0]?.error ||
            "Could not send email.";
        }
      } catch (error) {
        next.status = "failed";
        next.error = error instanceof Error ? error.message : "Could not send email.";
      }
      attempted = true;
      refresh();
    }
    if (run === runId && !works.some((work) => OPEN_STATUSES.has(work.status))) conclude();
  } finally {
    running = false;
    if (run === runId && works.some((work) => work.status === "queued")) void pump();
  }
}

bootBackgroundSend();
