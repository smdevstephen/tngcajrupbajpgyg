"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { EmailTemplate, TemplateStep } from "@/lib/types/email-template";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import {
  getTemplatesServerSnapshot,
  getTemplatesSnapshot,
  subscribeTemplates,
} from "@/lib/templates-storage";
import { whenPersisted } from "@/lib/client-sync";
import { batchesOf, SEND_BATCH_LIMIT } from "@/lib/send-batch";
import {
  createCandidateId,
  createHireId,
  createProspectId,
  getSendingServerSnapshot,
  getSendingSnapshot,
  saveSending,
  subscribeSending,
  type GmailAccount,
  type SendingState,
  type SentDetails,
  type SmtpAccount,
} from "@/lib/sending-storage";

const SECTIONS = [
  { id: "recruit", label: "Recruiting emails", short: "Recruit" },
  { id: "apply", label: "Application link", short: "Apply" },
  { id: "schedule", label: "Schedule calls", short: "Calls" },
  { id: "pm", label: "Project manager call", short: "PM call" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => values[key] || match);
}

const PERSONAL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "yahoo.co.jp",
  "yahoo.fr",
  "yahoo.de",
  "ymail.com",
  "rocketmail.com",
  "hotmail.com",
  "hotmail.co.uk",
  "hotmail.fr",
  "outlook.com",
  "outlook.co.uk",
  "live.com",
  "live.co.uk",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "aol.com",
  "gmx.com",
  "gmx.net",
  "gmx.de",
  "mail.com",
  "zoho.com",
  "fastmail.com",
  "tutanota.com",
  "tuta.com",
  "hey.com",
  "qq.com",
  "163.com",
  "126.com",
]);

const EMAIL_PATTERN =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

function classifyEmails(raw: string, existing: Set<string>) {
  const seen = new Set<string>();
  const personal: string[] = [];
  let invalid = 0;
  let work = 0;
  let duplicate = 0;
  for (const part of raw.split(/[\s,;]+/)) {
    const email = part.trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (!EMAIL_PATTERN.test(key)) {
      invalid += 1;
      continue;
    }
    if (seen.has(key) || existing.has(key)) {
      duplicate += 1;
      seen.add(key);
      continue;
    }
    seen.add(key);
    const domain = key.slice(key.lastIndexOf("@") + 1);
    if (!PERSONAL_DOMAINS.has(domain)) {
      work += 1;
      continue;
    }
    personal.push(email);
  }
  return { personal, invalid, work, duplicate };
}

function addToastMessage(added: number, declined: number, empty: boolean): string {
  if (empty) return "Enter at least one email.";
  const addedLabel = `${added} email${added === 1 ? "" : "s"} added`;
  const declinedLabel = `${declined} declined`;
  return `${addedLabel}. ${declinedLabel}.`;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const current = copy[index];
    copy[index] = copy[swapIndex];
    copy[swapIndex] = current;
  }
  return copy;
}

const BLANK_MAIL = {
  sentAt: null,
  templateId: null,
  sentSubject: null,
  sentBody: null,
  sentDetails: null,
  declined: false,
  declineNote: "",
};

function stillToSend(person: { sentAt: string | null; declined?: boolean }) {
  return !person.sentAt && !person.declined;
}

function DeclinedMark({ declined }: { declined: boolean }) {
  if (!declined) return null;
  return (
    <span className="rounded-full bg-[#9f1239] px-2 py-0.5 text-[11px] font-semibold text-white">
      Declined
    </span>
  );
}

const nextStepClass =
  "!bg-white !text-[#14532d] !shadow-none !ring-[0.5px] !ring-[#14532d] hover:!bg-[#eef6f1] disabled:opacity-40";

function DeclineButton({
  declined,
  note,
  onClick,
}: {
  declined: boolean;
  note: string;
  onClick: () => void;
}) {
  return (
    <Button
      variant="danger"
      aria-pressed={declined}
      disabled={note.trim().length > 0}
      className="disabled:opacity-40"
      onClick={onClick}
    >
      Declined
    </Button>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="danger" aria-label="Remove" className="h-12 w-12 px-0" onClick={onClick}>
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 7h16" strokeLinecap="round" />
        <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6.5 7l.8 12.2a1 1 0 0 0 1 .8h7.4a1 1 0 0 0 1-.8L18.5 7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M10 11v6M14 11v6" strokeLinecap="round" />
      </svg>
    </Button>
  );
}

type DeclineTarget = { id: string; email: string; note: string; declined: boolean };

function ResultToast({ message }: { message: string }) {
  return createPortal(
    <div
      role="status"
      className="ax-pop fixed bottom-5 left-1/2 z-[70] max-w-md -translate-x-1/2 rounded-full bg-ax-navy px-4 py-2.5 text-center text-sm font-semibold text-white shadow-[0_16px_40px_rgba(8,22,43,0.28)]"
    >
      {message}
    </div>,
    document.body,
  );
}

function AddEmailsDialog({
  value,
  onChange,
  onCancel,
  onAdd,
}: {
  value: string;
  onChange: (value: string) => void;
  onCancel: () => void;
  onAdd: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#08162b]/50 p-3 sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-emails-title"
        className="ax-pop w-full max-w-lg rounded-2xl bg-white p-5 shadow-[0_24px_60px_rgba(8,22,43,0.28)]"
        onSubmit={(event) => {
          event.preventDefault();
          onAdd();
        }}
      >
        <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">Recruiting emails</p>
        <h3 id="add-emails-title" className="mt-2 text-lg font-semibold text-ax-navy">
          Add emails
        </h3>
        <div className="mt-4">
          <Field
            label="Candidate emails"
            htmlFor="recruit-emails"
            hint="Personal addresses only. Work domains, invalid addresses, and duplicates are left out."
          >
            <TextArea
              id="recruit-emails"
              value={value}
              autoFocus
              placeholder={"alex@example.com\nsam@example.com"}
              onChange={(event) => onChange(event.target.value)}
              className="min-h-[140px]"
            />
          </Field>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" type="button" onClick={onAdd}>
            Add emails
          </Button>
        </div>
      </form>
    </div>
  );
}

function DeclineNoteDialog({
  email,
  note,
  alreadyDeclined,
  onCancel,
  onSave,
  onClear,
}: {
  email: string;
  note: string;
  alreadyDeclined: boolean;
  onCancel: () => void;
  onSave: (note: string) => void;
  onClear: () => void;
}) {
  const [value, setValue] = useState(note);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#08162b]/50 p-3 sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="decline-note-title"
        className="ax-pop w-full max-w-lg rounded-2xl bg-white p-5 shadow-[0_24px_60px_rgba(8,22,43,0.28)]"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(value);
        }}
      >
        <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">Declined</p>
        <h3 id="decline-note-title" className="mt-2 text-lg font-semibold text-ax-navy">
          {email}
        </h3>
        <div className="mt-4">
          <Field label="Why this candidate is declined" htmlFor="decline-note">
            <TextArea
              id="decline-note"
              value={value}
              className="min-h-[140px] !font-sans"
              onChange={(event) => setValue(event.target.value)}
            />
          </Field>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {alreadyDeclined && (
            <Button variant="danger" onClick={onClear}>
              Clear status
            </Button>
          )}
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Save
          </Button>
        </div>
      </form>
    </div>
  );
}

function templatesForStep(step: TemplateStep): EmailTemplate[] {
  return getTemplatesSnapshot().filter((template) => template.step === step);
}

function stampUnsent<
  T extends {
    sentAt: string | null;
    templateId: string | null;
    sentSubject: string | null;
    sentBody: string | null;
    sentDetails: SentDetails | null;
    declined?: boolean;
    declineNote?: string;
  },
>(people: T[], templates: EmailTemplate[], values: Record<string, string>, sentDetails: SentDetails): T[] {
  const sentAt = new Date().toISOString();
  let deck: EmailTemplate[] = [];
  return people.map((person) => {
    if (person.sentAt || person.declined) return person;
    if (deck.length === 0) deck = shuffle(templates);
    const template = deck.pop();
    if (!template) return person;
    return {
      ...person,
      sentAt,
      templateId: template.id,
      sentSubject: fill(template.subject, values),
      sentBody: fill(template.body, values),
      sentDetails,
    };
  });
}

type ReviewField = { label: string; value: string };

type ReviewTarget = {
  email: string;
  subject: string | null;
  body: string | null;
  fields: ReviewField[];
};

function withDeclineNote(
  fields: ReviewField[],
  person: { declined: boolean; declineNote?: string },
): ReviewField[] {
  if (!person.declined && !person.declineNote?.trim()) return fields;
  return [...fields, { label: "Declined note", value: person.declineNote?.trim() ?? "" }];
}

function senderFields(saved: SentDetails | null | undefined, state: SendingState): ReviewField[] {
  return [
    { label: "Recruiter name", value: saved?.recruiterName || state.recruiterName },
    { label: "Company name", value: saved?.companyName || state.companyName },
  ];
}

function sendAllLabel(count: number): string {
  return `Send all (${count})`;
}

function DeleteListedButton({ count, onDelete }: { count: number; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const noun = count === 1 ? "candidate" : "candidates";
  return (
    <>
      <Button
        variant="danger"
        className="disabled:opacity-40"
        disabled={count === 0}
        onClick={() => setOpen(true)}
      >
        {`Delete all (${count})`}
      </Button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#08162b]/50 p-3 sm:items-center sm:p-6"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-listed-title"
            className="ax-pop w-full max-w-md rounded-2xl bg-white p-5 shadow-[0_24px_60px_rgba(8,22,43,0.28)]"
          >
            <h3 id="delete-listed-title" className="text-lg font-semibold text-ax-navy">
              {`Delete ${count} ${noun}?`}
            </h3>
            <p className="mt-2 text-sm text-ax-muted">
              This removes the candidates currently listed in this step.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setOpen(false);
                  onDelete();
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function candidateQuery(email: string, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return needle.length === 0 || email.toLowerCase().includes(needle);
}

type SentFilter = "all" | "sent" | "not-sent";
type ActionFilter = "all" | "declined" | "next";

const MAIL_PROVIDERS: { id: string; label: string; domains: string[] }[] = [
  { id: "gmail", label: "Gmail", domains: ["gmail.com", "googlemail.com"] },
  { id: "outlook", label: "Outlook", domains: ["outlook.com", "hotmail.com", "live.com", "msn.com"] },
  { id: "yahoo", label: "Yahoo", domains: ["yahoo.com", "yahoo.co.uk", "ymail.com", "rocketmail.com"] },
  { id: "icloud", label: "iCloud", domains: ["icloud.com", "me.com", "mac.com"] },
  { id: "aol", label: "AOL", domains: ["aol.com"] },
  { id: "proton", label: "Proton", domains: ["proton.me", "protonmail.com", "pm.me"] },
  { id: "gmx", label: "GMX", domains: ["gmx.com", "gmx.net", "gmx.de"] },
  { id: "zoho", label: "Zoho", domains: ["zoho.com"] },
];

function mailProvider(address: string): { id: string; label: string } {
  const domain = address.split("@")[1]?.trim().toLowerCase() ?? "";
  const known = MAIL_PROVIDERS.find((provider) => provider.domains.includes(domain));
  if (known) return { id: known.id, label: known.label };
  return { id: domain || "other", label: domain || "Other" };
}

function emailTypeOptions(addresses: string[], selected: string): { id: string; label: string }[] {
  const present = new Map<string, string>();
  for (const address of addresses) {
    const provider = mailProvider(address);
    present.set(provider.id, provider.label);
  }
  if (selected !== "all" && !present.has(selected)) {
    const known = MAIL_PROVIDERS.find((provider) => provider.id === selected);
    present.set(selected, known?.label ?? selected);
  }
  const known = MAIL_PROVIDERS.filter((provider) => present.has(provider.id)).map((provider) => ({
    id: provider.id,
    label: provider.label,
  }));
  const other = [...present.entries()]
    .filter(([id]) => !MAIL_PROVIDERS.some((provider) => provider.id === id))
    .map(([id, label]) => ({ id, label }))
    .sort((left, right) => left.label.localeCompare(right.label));
  return [{ id: "all", label: "All" }, ...known, ...other];
}

function matchesEmail(filter: string, address: string): boolean {
  return filter === "all" || mailProvider(address).id === filter;
}

function matchesSent(filter: SentFilter, sent: boolean): boolean {
  if (filter === "sent") return sent;
  if (filter === "not-sent") return !sent;
  return true;
}

function matchesAction(
  filter: ActionFilter,
  person: { declined: boolean; advanced?: boolean },
): boolean {
  if (filter === "declined") return person.declined;
  if (filter === "next") return Boolean(person.advanced);
  return true;
}

const SENT_FILTERS: { id: SentFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "not-sent", label: "Not sent" },
  { id: "sent", label: "Sent" },
];

const ACTION_FILTERS: { id: ActionFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "declined", label: "Declined" },
  { id: "next", label: "Next step" },
];

function tagTone(id: string): string {
  const tones: Record<string, string> = {
    gmail: "bg-[#fde8e6] text-[#c5221f]",
    outlook: "bg-[#e5f1fb] text-[#0b5cab]",
    yahoo: "bg-[#f3e8ff] text-[#6b21a8]",
    icloud: "bg-[#eef2ff] text-[#3730a3]",
    aol: "bg-[#e7f6f2] text-[#0f766e]",
    proton: "bg-[#efe7fb] text-[#6d28d9]",
    gmx: "bg-[#e7f6ee] text-[#166534]",
    zoho: "bg-[#fff4e0] text-[#b45309]",
    sent: "bg-[#d8f3e4] text-[#146c43]",
    "not-sent": "bg-[#fff1d6] text-[#9a6700]",
    declined: "bg-[#ffe4e6] text-[#9f1239]",
    next: "bg-[#dbeafe] text-[#1d4ed8]",
  };
  return tones[id] ?? "bg-[#dff6f3] text-[#0f766e]";
}

function FilterMenu<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = options.find((item) => item.id === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    function closeOnOutside(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <Field label={label} htmlFor={id}>
      <div ref={rootRef} className="relative mt-1.5">
        <button
          id={id}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl bg-white px-3 text-left text-sm font-medium text-ax-ink shadow-[0_4px_14px_rgba(8,22,43,0.04)] ring-[0.5px] ring-ax-line transition duration-200 hover:ring-ax-blue focus-visible:shadow-[0_10px_24px_rgba(0,130,202,0.16)] focus-visible:ring-2 focus-visible:ring-ax-blue focus-visible:outline-none"
          onClick={() => setOpen((shown) => !shown)}
        >
          <span className="truncate">{current.label}</span>
          <svg
            viewBox="0 0 20 20"
            className={`h-4 w-4 shrink-0 text-ax-muted transition ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M5 7.5 10 12.5 15 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {open && (
          <ul
            role="listbox"
            aria-labelledby={id}
            className="absolute z-30 mt-2 w-full overflow-hidden rounded-xl bg-white p-1.5 shadow-[0_18px_40px_rgba(8,22,43,0.16)] ring-[0.5px] ring-ax-line"
          >
            {options.map((option) => {
              const selected = option.id === value;
              return (
                <li key={option.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                      selected ? "bg-ax-navy text-white" : "text-ax-ink hover:bg-[#eef5fb]"
                    }`}
                    onClick={() => {
                      onChange(option.id);
                      setOpen(false);
                    }}
                  >
                    {option.label}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Field>
  );
}

function CandidateTools({
  searchId,
  query,
  onQuery,
  addresses,
  email,
  onEmail,
  sent,
  onSent,
  action,
  onAction,
  includeNext = true,
}: {
  searchId: string;
  query: string;
  onQuery: (value: string) => void;
  addresses: string[];
  email: string;
  onEmail: (value: string) => void;
  sent: SentFilter;
  onSent: (value: SentFilter) => void;
  action: ActionFilter;
  onAction: (value: ActionFilter) => void;
  includeNext?: boolean;
}) {
  const emailOptions = emailTypeOptions(addresses, email);
  const actionOptions = includeNext ? ACTION_FILTERS : ACTION_FILTERS.filter((item) => item.id !== "next");
  const tags = [
    email !== "all"
      ? {
          id: "email",
          tone: email,
          label: emailOptions.find((item) => item.id === email)?.label ?? mailProvider(email).label,
        }
      : null,
    sent !== "all"
      ? { id: "sent", tone: sent, label: SENT_FILTERS.find((item) => item.id === sent)?.label ?? sent }
      : null,
    action !== "all"
      ? { id: "action", tone: action, label: ACTION_FILTERS.find((item) => item.id === action)?.label ?? action }
      : null,
  ].filter((tag): tag is { id: string; tone: string; label: string } => tag !== null);

  return (
    <div className="grid gap-3">
      <Field label="Search candidates" htmlFor={searchId}>
        <div className="mt-1.5 flex min-h-10 flex-wrap items-center gap-1.5 rounded-xl bg-white px-2 py-1 shadow-[0_4px_14px_rgba(8,22,43,0.04)] ring-[0.5px] ring-ax-line transition duration-200 focus-within:shadow-[0_10px_24px_rgba(0,130,202,0.16)] focus-within:ring-2 focus-within:ring-ax-blue">
          {tags.map((tag) => (
            <span
              key={tag.id}
              className={`inline-flex items-center gap-1 rounded-full py-0.5 pr-1 pl-2.5 text-xs font-semibold ${tagTone(tag.tone)}`}
            >
              {tag.label}
              <button
                type="button"
                aria-label={`Remove ${tag.label} filter`}
                className="flex h-5 w-5 items-center justify-center rounded-full text-sm leading-none hover:bg-white/70"
                onClick={() => {
                  if (tag.id === "email") onEmail("all");
                  else if (tag.id === "sent") onSent("all");
                  else onAction("all");
                }}
              >
                ×
              </button>
            </span>
          ))}
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder={tags.length === 0 ? "Search by email" : ""}
            className="min-w-[8rem] flex-1 border-0 bg-transparent px-1 py-1 text-sm text-ax-ink outline-none placeholder:text-[#8aa0b2]"
            onChange={(event) => onQuery(event.target.value)}
          />
        </div>
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <FilterMenu
          id={`${searchId}-email`}
          label="Email type"
          value={email}
          options={emailOptions}
          onChange={onEmail}
        />
        <FilterMenu id={`${searchId}-sent`} label="Sent" value={sent} options={SENT_FILTERS} onChange={onSent} />
        <FilterMenu
          id={`${searchId}-action`}
          label="Actions"
          value={action}
          options={actionOptions}
          onChange={onAction}
        />
      </div>
    </div>
  );
}

type SenderDetails = {
  recruiterName: string;
  companyName: string;
  senderEmail: string;
  delivery: SendingState["delivery"];
  gmailAccounts: GmailAccount[];
  smtpAccounts: SmtpAccount[];
  gmailAccountId: string;
  smtpAccountId: string;
  gmailAddress: string;
  gmailAppPassword: string;
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPassword: string;
  smtpSecure: boolean;
  pmName: string;
};

type MailedPerson = {
  id: string;
  email: string;
  sentAt: string | null;
  sentSubject: string | null;
  sentBody: string | null;
  sentDetails: SentDetails | null;
  declined?: boolean;
  declineNote?: string;
};

function senderFromState(state: SendingState): SenderDetails {
  const gmailAccounts = state.gmailAccounts ?? [];
  const smtpAccounts = state.smtpAccounts ?? [];
  const gmail = gmailAccounts.find((account) => account.id === state.gmailAccountId) ?? gmailAccounts[0];
  const smtp = smtpAccounts.find((account) => account.id === state.smtpAccountId) ?? smtpAccounts[0];
  return {
    recruiterName: state.recruiterName,
    companyName: state.companyName,
    senderEmail: state.senderEmail,
    delivery: state.delivery === "smtp" ? "smtp" : "gmail",
    gmailAccounts,
    smtpAccounts,
    gmailAccountId: gmail?.id ?? "",
    smtpAccountId: smtp?.id ?? "",
    gmailAddress: gmail?.address ?? "",
    gmailAppPassword: gmail?.appPassword ?? "",
    smtpHost: smtp?.host ?? "",
    smtpPort: smtp?.port || "587",
    smtpUser: smtp?.user ?? "",
    smtpPassword: smtp?.password ?? "",
    smtpSecure: Boolean(smtp?.secure),
    pmName: "",
  };
}

function savedSender(details: SenderDetails) {
  const gmail = details.gmailAccounts.find((account) => account.id === details.gmailAccountId);
  const smtp = details.smtpAccounts.find((account) => account.id === details.smtpAccountId);
  return {
    recruiterName: details.recruiterName,
    companyName: details.companyName,
    senderEmail: details.senderEmail,
    delivery: details.delivery,
    gmailAccountId: gmail?.id ?? "",
    smtpAccountId: smtp?.id ?? "",
    gmailAddress: gmail?.address ?? "",
    gmailAppPassword: gmail?.appPassword ?? "",
    smtpHost: smtp?.host ?? "",
    smtpPort: smtp?.port || "587",
    smtpUser: smtp?.user ?? "",
    smtpPassword: smtp?.password ?? "",
    smtpSecure: Boolean(smtp?.secure),
  };
}

type SendProgressUpdate = {
  done: number;
  total: number;
  email: string;
};

type SendProgress = (update: SendProgressUpdate) => void;

async function readSendResponse(response: Response, onProgress?: SendProgress) {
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
        done?: number;
        total?: number;
        error?: string;
        email?: string;
        sentIds?: string[];
        failed?: { id: string; error: string }[];
      };
      if (event.type === "progress") {
        onProgress?.({
          done: event.done ?? 0,
          total: event.total ?? 0,
          email: event.email ?? "",
        });
      }
      else if (event.type === "error") throw new Error(event.error || "Could not send email.");
      else if (event.type === "done") result = { sentIds: event.sentIds ?? [], failed: event.failed ?? [] };
    }
  }
  if (!result) throw new Error("Could not send email.");
  return result;
}

async function postMessages(
  details: SenderDetails,
  messages: { id: string; to: string; subject: string; text: string }[],
  onProgress?: SendProgress,
) {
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
      messages,
    }),
  });
  return readSendResponse(response, onProgress);
}

async function commitPeople<T extends MailedPerson>(
  before: T[],
  stamped: T[],
  details: SenderDetails,
  onProgress?: SendProgress,
  onCheckpoint?: (people: T[]) => void,
): Promise<{ people: T[]; notice: string }> {
  const already = new Set(before.filter((person) => person.sentAt).map((person) => person.id));
  const attempted = stamped.filter(
    (person) => person.sentAt && !already.has(person.id) && person.sentSubject && person.sentBody,
  );
  const countLabel = (count: number) => `${count} address${count === 1 ? "" : "es"}`;
  const via = details.delivery === "gmail" ? "Gmail" : "SMTP";
  const attemptedIds = new Set(attempted.map((person) => person.id));
  const sentIds = new Set<string>();
  const failed: { id: string; error: string }[] = [];
  const peopleNow = () =>
    stamped.map((person) =>
      attemptedIds.has(person.id) && !sentIds.has(person.id)
        ? { ...person, ...BLANK_MAIL, declined: person.declined ?? false, declineNote: person.declineNote ?? "" }
        : person,
    );
  const finish = () => {
    const people = peopleNow();
    if (failed.length === 0) return { people, notice: `Sent ${countLabel(sentIds.size)} through ${via}.` };
    return {
      people,
      notice: `Sent ${sentIds.size} through ${via}. ${failed.length} failed: ${failed[0]?.error ?? "The server refused the message."}`,
    };
  };

  if (attempted.length === 0) return finish();

  onProgress?.({ done: 0, total: attempted.length, email: "" });
  let finished = 0;
  for (const batch of batchesOf(attempted, SEND_BATCH_LIMIT)) {
    await whenPersisted();
    try {
      const payload = await postMessages(
        details,
        batch.map((person) => ({
          id: person.id,
          to: person.email,
          subject: person.sentSubject ?? "",
          text: person.sentBody ?? "",
        })),
        (update) =>
          onProgress?.({
            done: finished + update.done,
            total: attempted.length,
            email: update.email,
          }),
      );
      for (const id of payload.sentIds) sentIds.add(id);
      failed.push(...payload.failed);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not send email.";
      if (sentIds.size === 0 && failed.length === 0) {
        throw error instanceof Error ? error : new Error(message);
      }
      const start = attempted.findIndex((person) => person.id === batch[0]?.id);
      for (const person of attempted.slice(Math.max(start, 0))) {
        if (!sentIds.has(person.id) && !failed.some((item) => item.id === person.id)) {
          failed.push({ id: person.id, error: message });
        }
      }
      onCheckpoint?.(peopleNow());
      onProgress?.({ done: attempted.length, total: attempted.length, email: "" });
      return finish();
    }
    finished += batch.length;
    onProgress?.({ done: finished, total: attempted.length, email: "" });
    onCheckpoint?.(peopleNow());
  }
  return finish();
}

function useStepTemplates(step: TemplateStep): EmailTemplate[] {
  const templates = useSyncExternalStore(
    subscribeTemplates,
    getTemplatesSnapshot,
    getTemplatesServerSnapshot,
  );
  return templates.filter((template) => (template.step ?? 1) === step);
}

export function SendSections() {
  const [section, setSection] = useState<SectionId>("recruit");

  return (
    <div className="min-w-0 space-y-4">
      <div
        className="flex gap-1 overflow-x-auto rounded-md border border-ax-line bg-[#f7fafc] p-1"
        role="tablist"
        aria-label="Email sending sections"
      >
        {SECTIONS.map((item) => {
          const selected = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`min-h-11 shrink-0 rounded-md px-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ax-blue sm:flex-1 ${
                selected ? "bg-ax-navy text-white" : "text-ax-ink hover:bg-white"
              }`}
              onClick={() => setSection(item.id)}
            >
              <span className="sm:hidden">{item.short}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {section === "recruit" && <RecruitingEmails />}
      {section === "apply" && <ApplicationLink />}
      {section === "schedule" && <ScheduleCalls />}
      {section === "pm" && <ProjectManagerCalls />}
    </div>
  );
}

function RecruitingEmails() {
  const state = useSyncExternalStore(
    subscribeSending,
    getSendingSnapshot,
    getSendingServerSnapshot,
  );
  const templates = useStepTemplates(1);
  const [bulk, setBulk] = useState("");
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [askRecruiter, setAskRecruiter] = useState(false);
  const [review, setReview] = useState<ReviewTarget | null>(null);
  const [declineTarget, setDeclineTarget] = useState<DeclineTarget | null>(null);
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState("all");
  const [sentFilter, setSentFilter] = useState<SentFilter>("all");
  const [action, setAction] = useState<ActionFilter>("all");

  const selected = state.prospects.find((person) => person.id === selectedId) ?? state.prospects[0];
  const advancedIds = new Set(state.applicants.map((person) => person.sourceId));
  const visibleProspects = state.prospects.filter(
    (person) =>
      candidateQuery(person.email, query) &&
      matchesEmail(email, person.email) &&
      matchesSent(sentFilter, Boolean(person.sentAt)) &&
      matchesAction(action, {
        declined: person.declined,
        advanced: advancedIds.has(person.id),
      }),
  );
  const assigned = templates.find((item) => item.id === selected?.templateId);
  const unsent = state.prospects.filter(stillToSend).length;

  function addCandidates() {
    const current = getSendingSnapshot();
    const existing = new Set(current.prospects.map((person) => person.email.toLowerCase()));
    const { personal, invalid, work, duplicate } = classifyEmails(bulk, existing);
    const declined = invalid + work + duplicate;
    setToast({
      id: Date.now(),
      message: addToastMessage(personal.length, declined, personal.length === 0 && declined === 0),
    });
    if (personal.length === 0) return;
    const added = personal.map((email) => ({
      id: createProspectId(),
      name: "",
      email,
      ...BLANK_MAIL,
    }));
    saveSending({ ...current, prospects: [...added, ...current.prospects] });
    setSelectedId(added[0]?.id ?? null);
    setBulk("");
    setAdding(false);
  }

  function requestSend() {
    const current = getSendingSnapshot();
    if (templates.length === 0) {
      setNotice("Add a recruiting template first.");
      return;
    }
    if (current.prospects.length === 0) {
      setNotice("Add at least one candidate email.");
      return;
    }
    if (!current.prospects.some(stillToSend)) {
      setNotice("Every address in this list has already been sent or declined.");
      return;
    }
    setAskRecruiter(true);
  }

  async function sendAll(details: SenderDetails, report?: SendProgress) {
    const current = getSendingSnapshot();
    const stamped = stampUnsent(
      current.prospects,
      templatesForStep(1),
      {
        recruiter_name: details.recruiterName,
        company: details.companyName,
      },
      {
        recruiterName: details.recruiterName,
        companyName: details.companyName,
        senderEmail: details.senderEmail,
      },
    );
    const { people, notice } = await commitPeople(current.prospects, stamped, details, report, (next) => {
      saveSending({ ...current, ...savedSender(details), prospects: next });
    });
    saveSending({ ...current, ...savedSender(details), prospects: people });
    setNotice(notice);
  }

  function sendToNextStep(id: string) {
    const current = getSendingSnapshot();
    const person = current.prospects.find((item) => item.id === id);
    if (!person) return;
    if (person.declined) {
      setNotice(`${person.email} is declined.`);
      return;
    }
    if (!person.sentAt) {
      setNotice("Send the recruiting email before moving this candidate to the next step.");
      return;
    }
    if (current.applicants.some((item) => item.sourceId === id)) return;
    saveSending({
      ...current,
      applicants: [
        {
          id: createCandidateId(),
          name: "",
          email: person.email,
          sourceId: person.id,
          ...BLANK_MAIL,
        },
        ...current.applicants,
      ],
    });
    setSelectedId(id);
    setNotice(`${person.email} is in the application-link step.`);
  }

  function removeCandidate(id: string) {
    const current = getSendingSnapshot();
    saveSending({
      ...current,
      prospects: current.prospects.filter((item) => item.id !== id),
      applicants: current.applicants.filter((item) => item.sourceId !== id),
    });
    setSelectedId((currentId) => (currentId === id ? null : currentId));
  }

  function saveDecline(note: string) {
    if (!declineTarget) return;
    const current = getSendingSnapshot();
    saveSending({
      ...current,
      prospects: current.prospects.map((person) =>
        person.id === declineTarget.id ? { ...person, declined: true, declineNote: note.trim() } : person,
      ),
    });
    setDeclineTarget(null);
  }

  function clearDecline() {
    if (!declineTarget) return;
    const current = getSendingSnapshot();
    saveSending({
      ...current,
      prospects: current.prospects.map((person) =>
        person.id === declineTarget.id ? { ...person, declined: false, declineNote: "" } : person,
      ),
    });
    setDeclineTarget(null);
  }

  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <div className="space-y-4">
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setAdding(true)}>
            Add emails
          </Button>
          <DeleteListedButton
            count={visibleProspects.length}
            onDelete={() => {
              const ids = new Set(visibleProspects.map((person) => person.id));
              const current = getSendingSnapshot();
              saveSending({
                ...current,
                prospects: current.prospects.filter((person) => !ids.has(person.id)),
                applicants: current.applicants.filter((person) => !ids.has(person.sourceId)),
              });
              setSelectedId((currentId) => (currentId && ids.has(currentId) ? null : currentId));
            }}
          />
          <Button
            variant="primary"
            className="disabled:opacity-40"
            disabled={templates.length === 0 || unsent === 0}
            onClick={requestSend}
          >
            {sendAllLabel(unsent)}
          </Button>
        </div>

        <CandidateTools
          searchId="recruit-search"
          query={query}
          onQuery={setQuery}
          addresses={state.prospects.map((person) => person.email)}
          email={email}
          onEmail={setEmail}
          sent={sentFilter}
          onSent={setSentFilter}
          action={action}
          onAction={setAction}
        />
        <ul className="space-y-2">
          {state.prospects.length === 0 && (
            <li className="rounded-md border border-dashed border-ax-line px-3 py-8 text-center text-sm text-ax-muted">
              No candidate emails yet.
            </li>
          )}
          {state.prospects.length > 0 && visibleProspects.length === 0 && (
            <li className="rounded-md border border-dashed border-ax-line px-3 py-8 text-center text-sm text-ax-muted">
              No candidates match.
            </li>
          )}
          {visibleProspects.map((person) => {
            const sent = Boolean(person.sentAt);
            const advanced = advancedIds.has(person.id);
            const active = person.id === selected?.id;
            const openReview = () =>
              setReview({
                email: person.email,
                subject: person.sentSubject,
                body: person.sentBody,
                fields: withDeclineNote(senderFields(person.sentDetails, state), person),
              });
            return (
              <li
                key={person.id}
                className={`rounded-md border px-3 py-3 ${
                  active ? "border-ax-blue bg-white" : "border-ax-line bg-[#f7fafc]"
                }`}
                onDoubleClick={openReview}
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <button
                    type="button"
                    className="min-w-0 text-left"
                    onClick={() => setSelectedId(person.id)}
                  >
                    <span className="block truncate text-sm font-semibold text-ax-navy">
                      {person.email}
                    </span>
                    {person.templateId && (
                      <span className="mt-1 block truncate text-xs text-ax-muted">
                        {templates.find((item) => item.id === person.templateId)?.name ??
                          "Assigned template"}
                      </span>
                    )}
                    <span className="mt-2 flex flex-wrap gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          sent
                            ? "bg-[#e7f6ee] text-ax-green"
                            : "bg-white text-ax-muted ring-1 ring-ax-line"
                        }`}
                      >
                        {sent ? "Sent" : "Not sent"}
                      </span>
                      {advanced && (
                        <span className="rounded-full bg-[#e6f3fb] px-2 py-0.5 text-[11px] font-semibold text-ax-blue">
                          Next step
                        </span>
                      )}
                      <DeclinedMark declined={person.declined} />
                    </span>
                  </button>
                  <div className="flex flex-wrap gap-2" onDoubleClick={(event) => event.stopPropagation()}>
                    <Button variant="secondary" className="text-xs" onClick={openReview}>
                      Review
                    </Button>
                    <Button
                      variant="secondary"
                      className={nextStepClass}
                      disabled={!sent || advanced || person.declined}
                      onClick={() => sendToNextStep(person.id)}
                    >
                      Next step
                    </Button>
                    <DeclineButton
                      declined={person.declined}
                      note={person.declineNote}
                      onClick={() =>
                        setDeclineTarget({
                          id: person.id,
                          email: person.email,
                          note: person.declineNote,
                          declined: person.declined,
                        })
                      }
                    />
                    <RemoveButton onClick={() => removeCandidate(person.id)} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {notice && <p className="text-sm text-ax-navy">{notice}</p>}
      </div>

      <div className="min-w-0 rounded-md border border-ax-line bg-[#f7fafc] p-4">
        <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
          {assigned ? `Sent with ${assigned.name}` : "Own template"}
        </p>
        <p className="mt-2 text-sm text-ax-muted">
          {assigned
            ? `This address received “${assigned.name}”.`
            : `Send all gives each unsent address its own template from the ${templates.length} in this step.`}
        </p>
        {selected?.sentSubject ? (
          <>
            <p className="mt-3 text-sm font-semibold text-ax-navy">{selected.sentSubject}</p>
            <pre className="mt-3 max-h-[360px] overflow-auto text-sm leading-relaxed whitespace-pre-wrap text-ax-ink">
              {selected.sentBody}
            </pre>
          </>
        ) : null}
      </div>
      {askRecruiter && (
        <RecruiterNameDialog
          key={`${state.delivery}|${state.gmailAccountId}|${state.smtpAccountId}|${state.gmailAccounts.length}|${state.smtpAccounts.length}`}
          initial={senderFromState(state)}
          onCancel={() => setAskRecruiter(false)}
          onConfirm={async (details, report) => {
            await sendAll(details, report);
            setAskRecruiter(false);
          }}
        />
      )}
      {review && (
        <SentEmailDialog
          email={review.email}
          subject={review.subject}
          body={review.body}
          fields={review.fields}
          onClose={() => setReview(null)}
        />
      )}
      {declineTarget && (
        <DeclineNoteDialog
          email={declineTarget.email}
          note={declineTarget.note}
          alreadyDeclined={declineTarget.declined}
          onCancel={() => setDeclineTarget(null)}
          onSave={saveDecline}
          onClear={clearDecline}
        />
      )}
      {adding && (
        <AddEmailsDialog
          value={bulk}
          onChange={setBulk}
          onCancel={() => {
            setAdding(false);
            setBulk("");
          }}
          onAdd={addCandidates}
        />
      )}
      {toast && <ResultToast key={toast.id} message={toast.message} />}
    </div>
  );
}

function ApplicationLink() {
  const state = useSyncExternalStore(
    subscribeSending,
    getSendingSnapshot,
    getSendingServerSnapshot,
  );
  const templates = useStepTemplates(2);
  const [notice, setNotice] = useState<string | null>(null);
  const [askRecruiter, setAskRecruiter] = useState(false);
  const [review, setReview] = useState<ReviewTarget | null>(null);
  const [declineTarget, setDeclineTarget] = useState<DeclineTarget | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState("all");
  const [sentFilter, setSentFilter] = useState<SentFilter>("all");
  const [action, setAction] = useState<ActionFilter>("all");
  const url = state.applicationUrl;
  const selected = state.applicants.find((person) => person.id === selectedId) ?? state.applicants[0];
  const advancedEmails = new Set(state.candidates.map((person) => person.email.toLowerCase()));
  const visibleApplicants = state.applicants.filter(
    (person) =>
      candidateQuery(person.email, query) &&
      matchesEmail(email, person.email) &&
      matchesSent(sentFilter, Boolean(person.sentAt)) &&
      matchesAction(action, {
        declined: person.declined,
        advanced: advancedEmails.has(person.email.toLowerCase()),
      }),
  );
  const assigned = templates.find((item) => item.id === selected?.templateId);
  const unsent = state.applicants.filter(stillToSend).length;

  function requestSend() {
    const current = getSendingSnapshot();
    const clean = current.applicationUrl.trim();
    if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
      setNotice("Enter a full application link, including https://.");
      return;
    }
    if (templates.length === 0) {
      setNotice("Add an application-link template first.");
      return;
    }
    if (current.applicants.length === 0) {
      setNotice("Move at least one candidate here from Recruiting emails.");
      return;
    }
    if (!current.applicants.some(stillToSend)) {
      setNotice("Every address in this step has already been sent or declined.");
      return;
    }
    setAskRecruiter(true);
  }

  async function sendAll(details: SenderDetails, report?: SendProgress) {
    const current = getSendingSnapshot();
    const stamped = stampUnsent(
      current.applicants,
      templatesForStep(2),
      {
        recruiter_name: details.recruiterName,
        company: details.companyName,
        application_url: current.applicationUrl.trim(),
      },
      {
        recruiterName: details.recruiterName,
        companyName: details.companyName,
        senderEmail: details.senderEmail,
        applicationUrl: current.applicationUrl.trim(),
      },
    );
    const { people, notice } = await commitPeople(current.applicants, stamped, details, report, (next) => {
      saveSending({
        ...current,
        ...savedSender(details),
        applicationUrl: current.applicationUrl.trim(),
        applicants: next,
      });
    });
    saveSending({
      ...current,
      ...savedSender(details),
      applicationUrl: current.applicationUrl.trim(),
      applicants: people,
    });
    setNotice(notice);
  }

  function sendToNextStep(id: string) {
    const current = getSendingSnapshot();
    const person = current.applicants.find((item) => item.id === id);
    if (!person) return;
    if (person.declined) {
      setNotice(`${person.email} is declined.`);
      return;
    }
    if (!person.sentAt) {
      setNotice("Send the application email before moving this candidate to the next step.");
      return;
    }
    if (current.candidates.some((item) => item.email.toLowerCase() === person.email.toLowerCase())) return;
    const candidateId = createCandidateId();
    saveSending({
      ...current,
      candidates: [
        {
          id: candidateId,
          name: "",
          email: person.email,
          ...BLANK_MAIL,
        },
        ...current.candidates,
      ],
      schedule: {
        ...current.schedule,
        candidateId: current.schedule.candidateId || candidateId,
      },
    });
    setSelectedId(id);
    setNotice(`${person.email} is in the technical-call step.`);
  }

  function saveDecline(note: string) {
    if (!declineTarget) return;
    const current = getSendingSnapshot();
    saveSending({
      ...current,
      applicants: current.applicants.map((person) =>
        person.id === declineTarget.id ? { ...person, declined: true, declineNote: note.trim() } : person,
      ),
    });
    setDeclineTarget(null);
  }

  function clearDecline() {
    if (!declineTarget) return;
    const current = getSendingSnapshot();
    saveSending({
      ...current,
      applicants: current.applicants.map((person) =>
        person.id === declineTarget.id ? { ...person, declined: false, declineNote: "" } : person,
      ),
    });
    setDeclineTarget(null);
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Field
          label="Submit application link"
          htmlFor="application-url"
          hint="Filled into {{application_url}}."
        >
          <TextInput
            id="application-url"
            type="url"
            inputMode="url"
            placeholder="https://"
            value={url}
            onChange={(event) =>
              saveSending({ ...getSendingSnapshot(), applicationUrl: event.target.value })
            }
          />
        </Field>
        <div>
          <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
            Candidates in this step
          </p>
          <div className="mt-2">
            <CandidateTools
              searchId="apply-search"
              query={query}
              onQuery={setQuery}
              addresses={state.applicants.map((person) => person.email)}
              email={email}
              onEmail={setEmail}
              sent={sentFilter}
              onSent={setSentFilter}
              action={action}
              onAction={setAction}
            />
          </div>
          <ul className="mt-2 space-y-2">
            {state.applicants.length === 0 && (
              <li className="rounded-md border border-dashed border-ax-line px-3 py-6 text-center text-sm text-ax-muted">
                Move people here one at a time with Next step on Recruiting emails.
              </li>
            )}
            {state.applicants.length > 0 && visibleApplicants.length === 0 && (
              <li className="rounded-md border border-dashed border-ax-line px-3 py-6 text-center text-sm text-ax-muted">
                No candidates match.
              </li>
            )}
            {visibleApplicants.map((person) => {
              const sent = Boolean(person.sentAt);
              const advanced = advancedEmails.has(person.email.toLowerCase());
              const active = person.id === selected?.id;
              const openReview = () =>
                setReview({
                  email: person.email,
                  subject: person.sentSubject,
                  body: person.sentBody,
                  fields: withDeclineNote(
                    [
                      ...senderFields(person.sentDetails, state),
                      {
                        label: "Submit application link",
                        value: person.sentDetails?.applicationUrl ?? state.applicationUrl,
                      },
                    ],
                    person,
                  ),
                });
              return (
                <li
                  key={person.id}
                  className={`rounded-md border px-3 py-3 ${
                    active ? "border-ax-blue bg-white" : "border-ax-line bg-[#f7fafc]"
                  }`}
                  onDoubleClick={openReview}
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <button
                      type="button"
                      className="min-w-0 text-left"
                      onClick={() => setSelectedId(person.id)}
                    >
                      <span className="block truncate text-sm font-semibold text-ax-navy">
                        {person.email}
                      </span>
                      {person.templateId && (
                        <span className="mt-1 block truncate text-xs text-ax-muted">
                          {templates.find((item) => item.id === person.templateId)?.name ??
                            "Assigned template"}
                        </span>
                      )}
                      <span className="mt-2 flex flex-wrap gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            sent
                              ? "bg-[#e7f6ee] text-ax-green"
                              : "bg-white text-ax-muted ring-1 ring-ax-line"
                          }`}
                        >
                          {sent ? "Sent" : "Not sent"}
                        </span>
                        {advanced && (
                          <span className="rounded-full bg-[#e6f3fb] px-2 py-0.5 text-[11px] font-semibold text-ax-blue">
                            Next step
                          </span>
                        )}
                        <DeclinedMark declined={person.declined} />
                      </span>
                    </button>
                    <div className="flex flex-wrap gap-2" onDoubleClick={(event) => event.stopPropagation()}>
                      <Button variant="secondary" className="text-xs" onClick={openReview}>
                        Review
                      </Button>
                      <Button
                        variant="secondary"
                        className={nextStepClass}
                        disabled={!sent || advanced || person.declined}
                        onClick={() => sendToNextStep(person.id)}
                      >
                        Next step
                      </Button>
                      <DeclineButton
                      declined={person.declined}
                      note={person.declineNote}
                      onClick={() =>
                        setDeclineTarget({
                          id: person.id,
                          email: person.email,
                          note: person.declineNote,
                          declined: person.declined,
                        })
                      }
                    />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            variant="secondary"
            onClick={() => {
              const clean = url.trim();
              saveSending({ ...getSendingSnapshot(), applicationUrl: clean });
              setNotice(clean ? "Application link saved." : "Application link cleared.");
            }}
          >
            Save link
          </Button>
          <DeleteListedButton
            count={visibleApplicants.length}
            onDelete={() => {
              const ids = new Set(visibleApplicants.map((person) => person.id));
              const current = getSendingSnapshot();
              saveSending({
                ...current,
                applicants: current.applicants.filter((person) => !ids.has(person.id)),
              });
              setSelectedId((currentId) => (currentId && ids.has(currentId) ? null : currentId));
            }}
          />
          <Button
            variant="primary"
            className="disabled:opacity-40"
            disabled={templates.length === 0 || unsent === 0}
            onClick={requestSend}
          >
            {sendAllLabel(unsent)}
          </Button>
        </div>
        {notice && <p className="text-sm text-ax-navy">{notice}</p>}
      </div>
      <article className="min-w-0 rounded-md border border-ax-line bg-[#f7fafc] p-4 text-sm leading-relaxed text-ax-ink">
        <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
          {assigned ? `Sent with ${assigned.name}` : "Own template"}
        </p>
        <p className="mt-2 text-sm text-ax-muted">
          {assigned
            ? `This address received “${assigned.name}”.`
            : `Send all gives each unsent address its own template from the ${templates.length} in this step.`}
        </p>
        {selected?.sentSubject ? (
          <>
            <p className="mt-3 font-semibold text-ax-navy">{selected.sentSubject}</p>
            <pre className="mt-3 max-h-[320px] overflow-auto text-sm leading-relaxed whitespace-pre-wrap text-ax-ink">
              {selected.sentBody}
            </pre>
          </>
        ) : null}
      </article>
      {askRecruiter && (
        <RecruiterNameDialog
          key={`${state.delivery}|${state.gmailAccountId}|${state.smtpAccountId}|${state.gmailAccounts.length}|${state.smtpAccounts.length}`}
          initial={senderFromState(state)}
          onCancel={() => setAskRecruiter(false)}
          onConfirm={async (details, report) => {
            await sendAll(details, report);
            setAskRecruiter(false);
          }}
        />
      )}
      {review && (
        <SentEmailDialog
          email={review.email}
          subject={review.subject}
          body={review.body}
          fields={review.fields}
          onClose={() => setReview(null)}
        />
      )}
      {declineTarget && (
        <DeclineNoteDialog
          email={declineTarget.email}
          note={declineTarget.note}
          alreadyDeclined={declineTarget.declined}
          onCancel={() => setDeclineTarget(null)}
          onSave={saveDecline}
          onClear={clearDecline}
        />
      )}
    </div>
  );
}

function ScheduleCalls() {
  const state = useSyncExternalStore(
    subscribeSending,
    getSendingSnapshot,
    getSendingServerSnapshot,
  );
  const templates = useStepTemplates(3);
  const [notice, setNotice] = useState<string | null>(null);
  const [askRecruiter, setAskRecruiter] = useState(false);
  const [review, setReview] = useState<ReviewTarget | null>(null);
  const [declineTarget, setDeclineTarget] = useState<DeclineTarget | null>(null);
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState("all");
  const [sentFilter, setSentFilter] = useState<SentFilter>("all");
  const [action, setAction] = useState<ActionFilter>("all");
  const selected =
    state.candidates.find((candidate) => candidate.id === state.schedule.candidateId) ??
    state.candidates[0];
  const hiredEmails = new Set(state.hires.map((person) => person.email.toLowerCase()));
  const visibleCandidates = state.candidates.filter(
    (candidate) =>
      candidateQuery(candidate.email, query) &&
      matchesEmail(email, candidate.email) &&
      matchesSent(sentFilter, Boolean(candidate.sentAt)) &&
      matchesAction(action, {
        declined: candidate.declined,
        advanced: hiredEmails.has(candidate.email.toLowerCase()),
      }),
  );
  const assigned = templates.find((item) => item.id === selected?.templateId);
  const unsent = state.candidates.filter(stillToSend).length;

  function updateSchedule(patch: Partial<typeof state.schedule>) {
    saveSending({ ...getSendingSnapshot(), schedule: { ...getSendingSnapshot().schedule, ...patch } });
  }

  function sendToNextStep(id: string) {
    const current = getSendingSnapshot();
    const person = current.candidates.find((item) => item.id === id);
    if (!person) return;
    if (person.declined) {
      setNotice(`${person.email} is declined.`);
      return;
    }
    if (!person.sentAt) {
      setNotice("Send the technical-call email before moving this candidate to the next step.");
      return;
    }
    if (current.hires.some((item) => item.email.toLowerCase() === person.email.toLowerCase())) return;
    const hireId = createHireId();
    saveSending({
      ...current,
      hires: [{ id: hireId, name: "", email: person.email, ...BLANK_MAIL }, ...current.hires],
      pmCall: { ...current.pmCall, hireId: current.pmCall.hireId || hireId },
    });
    setNotice(`${person.email} is in the project-manager step.`);
  }

  function saveDecline(note: string) {
    if (!declineTarget) return;
    const current = getSendingSnapshot();
    saveSending({
      ...current,
      candidates: current.candidates.map((person) =>
        person.id === declineTarget.id ? { ...person, declined: true, declineNote: note.trim() } : person,
      ),
    });
    setDeclineTarget(null);
  }

  function clearDecline() {
    if (!declineTarget) return;
    const current = getSendingSnapshot();
    saveSending({
      ...current,
      candidates: current.candidates.map((person) =>
        person.id === declineTarget.id ? { ...person, declined: false, declineNote: "" } : person,
      ),
    });
    setDeclineTarget(null);
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="space-y-3">
        <p className="text-sm text-ax-muted">
          People arrive here from Next step on Application link.
        </p>
        <CandidateTools
          searchId="schedule-search"
          query={query}
          onQuery={setQuery}
          addresses={state.candidates.map((person) => person.email)}
          email={email}
          onEmail={setEmail}
          sent={sentFilter}
          onSent={setSentFilter}
          action={action}
          onAction={setAction}
        />
        <ul className="max-h-64 space-y-1 overflow-auto">
          {state.candidates.length === 0 && (
            <li className="rounded-md border border-dashed border-ax-line px-3 py-6 text-center text-sm text-ax-muted">
              No candidates from the application step yet.
            </li>
          )}
          {state.candidates.length > 0 && visibleCandidates.length === 0 && (
            <li className="rounded-md border border-dashed border-ax-line px-3 py-6 text-center text-sm text-ax-muted">
              No candidates match.
            </li>
          )}
          {visibleCandidates.map((candidate) => {
            const active = candidate.id === (selected?.id ?? state.schedule.candidateId);
            const advanced = hiredEmails.has(candidate.email.toLowerCase());
            const openReview = () =>
              setReview({
                email: candidate.email,
                subject: candidate.sentSubject,
                body: candidate.sentBody,
                fields: withDeclineNote(
                  [
                    ...senderFields(candidate.sentDetails, state),
                    {
                      label: "Technical call link",
                      value: candidate.sentDetails?.callLink ?? state.schedule.callLink,
                    },
                  ],
                  candidate,
                ),
              });
            return (
              <li key={candidate.id} className="flex flex-wrap items-center gap-2" onDoubleClick={openReview}>
                <button
                  type="button"
                  className={`flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 rounded-md px-3 text-left text-sm ${
                    active ? "bg-white ring-1 ring-ax-blue" : "hover:bg-[#f7fafc]"
                  }`}
                  onClick={() => updateSchedule({ candidateId: candidate.id })}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ax-navy">{candidate.email}</span>
                    {candidate.templateId && (
                      <span className="block truncate text-xs text-ax-muted">
                        {templates.find((item) => item.id === candidate.templateId)?.name ??
                          "Assigned template"}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        candidate.sentAt
                          ? "bg-[#e7f6ee] text-ax-green"
                          : "bg-white text-ax-muted ring-1 ring-ax-line"
                      }`}
                    >
                      {candidate.sentAt ? "Sent" : "Not sent"}
                    </span>
                    <DeclinedMark declined={candidate.declined} />
                  </span>
                </button>
                <Button
                  variant="secondary"
                  className="shrink-0 text-xs"
                  onClick={openReview}
                  onDoubleClick={(event) => event.stopPropagation()}
                >
                  Review
                </Button>
                <Button
                  variant="secondary"
                  className={`shrink-0 ${nextStepClass}`}
                  disabled={!candidate.sentAt || advanced || candidate.declined}
                  onClick={() => sendToNextStep(candidate.id)}
                  onDoubleClick={(event) => event.stopPropagation()}
                >
                  Next step
                </Button>
                <span onDoubleClick={(event) => event.stopPropagation()}>
                  <DeclineButton
                    declined={candidate.declined}
                    note={candidate.declineNote}
                    onClick={() =>
                      setDeclineTarget({
                        id: candidate.id,
                        email: candidate.email,
                        note: candidate.declineNote,
                        declined: candidate.declined,
                      })
                    }
                  />
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-4 rounded-md border border-ax-line bg-[#f7fafc] p-4">
        <Field label="Technical call link" htmlFor="call-link" hint="Filled into {{call_link}}.">
          <TextInput
            id="call-link"
            type="url"
            placeholder="https://"
            value={state.schedule.callLink}
            onChange={(event) => updateSchedule({ callLink: event.target.value })}
          />
        </Field>
        <article className="text-sm leading-relaxed text-ax-ink">
          <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
            {assigned ? `Sent with ${assigned.name}` : "Own template"}
          </p>
          <p className="mt-2 text-ax-muted">
            {assigned
              ? `This address received “${assigned.name}”.`
              : `Send all gives each unsent address its own template from the ${templates.length} in this step.`}
          </p>
          {selected?.sentSubject ? (
            <>
              <p className="mt-3 font-semibold text-ax-navy">{selected.sentSubject}</p>
              <pre className="mt-3 max-h-64 overflow-auto text-sm leading-relaxed whitespace-pre-wrap">
                {selected.sentBody}
              </pre>
            </>
          ) : null}
        </article>
        <div className="flex flex-wrap gap-2">
        <DeleteListedButton
          count={visibleCandidates.length}
          onDelete={() => {
            const ids = new Set(visibleCandidates.map((person) => person.id));
            const current = getSendingSnapshot();
            saveSending({
              ...current,
              candidates: current.candidates.filter((person) => !ids.has(person.id)),
              schedule: {
                ...current.schedule,
                candidateId: ids.has(current.schedule.candidateId) ? "" : current.schedule.candidateId,
              },
            });
          }}
        />
        <Button
          variant="primary"
          className="disabled:opacity-40"
          disabled={templates.length === 0 || unsent === 0}
          onClick={() => {
            const current = getSendingSnapshot();
            if (!current.schedule.callLink.trim().startsWith("http")) {
              setNotice("Enter the technical call link, including https://.");
              return;
            }
            if (templates.length === 0) {
              setNotice("Add a technical-call template first.");
              return;
            }
            if (!current.candidates.some(stillToSend)) {
              setNotice("Every address in this step has already been sent or declined.");
              return;
            }
            setAskRecruiter(true);
          }}
        >
          {sendAllLabel(unsent)}
        </Button>
        </div>
        {notice && <p className="text-sm text-ax-navy">{notice}</p>}
      </div>
      {askRecruiter && (
        <RecruiterNameDialog
          key={`${state.delivery}|${state.gmailAccountId}|${state.smtpAccountId}|${state.gmailAccounts.length}|${state.smtpAccounts.length}`}
          initial={senderFromState(state)}
          onCancel={() => setAskRecruiter(false)}
          onConfirm={async (details, report) => {
            const current = getSendingSnapshot();
            const stamped = stampUnsent(
              current.candidates,
              templatesForStep(3),
              {
        recruiter_name: details.recruiterName,
        company: details.companyName,
        call_link: current.schedule.callLink.trim(),
              },
              {
                recruiterName: details.recruiterName,
                companyName: details.companyName,
                senderEmail: details.senderEmail,
                callLink: current.schedule.callLink.trim(),
              },
            );
            const { people, notice } = await commitPeople(current.candidates, stamped, details, report, (next) => {
              saveSending({ ...current, ...savedSender(details), candidates: next });
            });
            saveSending({ ...current, ...savedSender(details), candidates: people });
            setNotice(notice);
            setAskRecruiter(false);
          }}
        />
      )}
      {review && (
        <SentEmailDialog
          email={review.email}
          subject={review.subject}
          body={review.body}
          fields={review.fields}
          onClose={() => setReview(null)}
        />
      )}
      {declineTarget && (
        <DeclineNoteDialog
          email={declineTarget.email}
          note={declineTarget.note}
          alreadyDeclined={declineTarget.declined}
          onCancel={() => setDeclineTarget(null)}
          onSave={saveDecline}
          onClear={clearDecline}
        />
      )}
    </div>
  );
}

function ProjectManagerCalls() {
  const state = useSyncExternalStore(
    subscribeSending,
    getSendingSnapshot,
    getSendingServerSnapshot,
  );
  const templates = useStepTemplates(4);
  const [notice, setNotice] = useState<string | null>(null);
  const [askRecruiter, setAskRecruiter] = useState(false);
  const [review, setReview] = useState<ReviewTarget | null>(null);
  const [declineTarget, setDeclineTarget] = useState<DeclineTarget | null>(null);
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState("all");
  const [sentFilter, setSentFilter] = useState<SentFilter>("all");
  const [action, setAction] = useState<ActionFilter>("all");
  const selected = state.hires.find((hire) => hire.id === state.pmCall.hireId) ?? state.hires[0];
  const visibleHires = state.hires.filter(
    (hire) =>
      candidateQuery(hire.email, query) &&
      matchesEmail(email, hire.email) &&
      matchesSent(sentFilter, Boolean(hire.sentAt)) &&
      matchesAction(action, { declined: hire.declined }),
  );
  const assigned = templates.find((item) => item.id === selected?.templateId);
  const unsent = state.hires.filter(stillToSend).length;

  function updateCall(patch: Partial<typeof state.pmCall>) {
    const current = getSendingSnapshot();
    saveSending({ ...current, pmCall: { ...current.pmCall, ...patch } });
  }

  function saveDecline(note: string) {
    if (!declineTarget) return;
    const current = getSendingSnapshot();
    saveSending({
      ...current,
      hires: current.hires.map((person) =>
        person.id === declineTarget.id ? { ...person, declined: true, declineNote: note.trim() } : person,
      ),
    });
    setDeclineTarget(null);
  }

  function clearDecline() {
    if (!declineTarget) return;
    const current = getSendingSnapshot();
    saveSending({
      ...current,
      hires: current.hires.map((person) =>
        person.id === declineTarget.id ? { ...person, declined: false, declineNote: "" } : person,
      ),
    });
    setDeclineTarget(null);
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="space-y-3">
        <p className="text-sm text-ax-muted">
          People arrive here from Next step on Schedule calls.
        </p>
        <CandidateTools
          searchId="pm-search"
          query={query}
          onQuery={setQuery}
          addresses={state.hires.map((person) => person.email)}
          email={email}
          onEmail={setEmail}
          sent={sentFilter}
          onSent={setSentFilter}
          action={action}
          onAction={setAction}
          includeNext={false}
        />
        <ul className="max-h-64 space-y-1 overflow-auto">
          {state.hires.length === 0 && (
            <li className="rounded-md border border-dashed border-ax-line px-3 py-6 text-center text-sm text-ax-muted">
              No candidates from the technical-call step yet.
            </li>
          )}
          {state.hires.length > 0 && visibleHires.length === 0 && (
            <li className="rounded-md border border-dashed border-ax-line px-3 py-6 text-center text-sm text-ax-muted">
              No candidates match.
            </li>
          )}
          {visibleHires.map((hire) => {
            const active = hire.id === state.pmCall.hireId;
            const openReview = () =>
              setReview({
                email: hire.email,
                subject: hire.sentSubject,
                body: hire.sentBody,
                fields: withDeclineNote(
                  [
                    ...senderFields(hire.sentDetails, state),
                    {
                      label: "Project manager call link",
                      value: hire.sentDetails?.callLink ?? state.pmCall.callLink,
                    },
                    { label: "Project manager", value: hire.sentDetails?.pmName ?? state.pmCall.pmName },
                    {
                      label: "Project manager email",
                      value: hire.sentDetails?.pmEmail ?? state.pmCall.pmEmail,
                    },
                  ],
                  hire,
                ),
              });
            return (
              <li key={hire.id} className="flex flex-wrap items-center gap-2" onDoubleClick={openReview}>
                <button
                  type="button"
                  className={`flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 rounded-md px-3 text-left text-sm ${
                    active ? "bg-white ring-1 ring-ax-blue" : "hover:bg-[#f7fafc]"
                  }`}
                  onClick={() => updateCall({ hireId: hire.id })}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ax-navy">{hire.email}</span>
                    {hire.templateId && (
                      <span className="block truncate text-xs text-ax-muted">
                        {templates.find((item) => item.id === hire.templateId)?.name ??
                          "Assigned template"}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        hire.sentAt ? "bg-[#e7f6ee] text-ax-green" : "bg-white text-ax-muted ring-1 ring-ax-line"
                      }`}
                    >
                      {hire.sentAt ? "Sent" : "Not sent"}
                    </span>
                    <DeclinedMark declined={hire.declined} />
                  </span>
                </button>
                <Button
                  variant="secondary"
                  className="shrink-0 text-xs"
                  onClick={openReview}
                  onDoubleClick={(event) => event.stopPropagation()}
                >
                  Review
                </Button>
                <span onDoubleClick={(event) => event.stopPropagation()}>
                  <DeclineButton
                    declined={hire.declined}
                    note={hire.declineNote}
                    onClick={() =>
                      setDeclineTarget({
                        id: hire.id,
                        email: hire.email,
                        note: hire.declineNote,
                        declined: hire.declined,
                      })
                    }
                  />
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-4 rounded-md border border-ax-line bg-[#f7fafc] p-4">
        <Field label="Project manager call link" htmlFor="pm-link" hint="Filled into {{call_link}}.">
          <TextInput
            id="pm-link"
            type="url"
            placeholder="https://"
            value={state.pmCall.callLink}
            onChange={(event) => updateCall({ callLink: event.target.value })}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Project manager" htmlFor="pm-name" hint="Filled into {{pm_name}}.">
            <TextInput
              id="pm-name"
              value={state.pmCall.pmName}
              onChange={(event) => updateCall({ pmName: event.target.value })}
            />
          </Field>
          <Field label="Project manager email" htmlFor="pm-email" hint="Filled into {{pm_email}}.">
            <TextInput
              id="pm-email"
              type="email"
              value={state.pmCall.pmEmail}
              onChange={(event) => updateCall({ pmEmail: event.target.value })}
            />
          </Field>
        </div>
        <article className="text-sm leading-relaxed text-ax-ink">
          <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
            {assigned ? `Sent with ${assigned.name}` : "Own template"}
          </p>
          <p className="mt-2 text-ax-muted">
            {assigned
              ? `This address received “${assigned.name}”.`
              : `Send all gives each unsent address its own template from the ${templates.length} in this step.`}
          </p>
          {selected?.sentSubject ? (
            <>
              <p className="mt-3 font-semibold text-ax-navy">{selected.sentSubject}</p>
              <pre className="mt-3 max-h-64 overflow-auto text-sm leading-relaxed whitespace-pre-wrap">
                {selected.sentBody}
              </pre>
            </>
          ) : null}
        </article>
        <div className="flex flex-wrap gap-2">
        <DeleteListedButton
          count={visibleHires.length}
          onDelete={() => {
            const ids = new Set(visibleHires.map((person) => person.id));
            const current = getSendingSnapshot();
            saveSending({
              ...current,
              hires: current.hires.filter((person) => !ids.has(person.id)),
              pmCall: {
                ...current.pmCall,
                hireId: ids.has(current.pmCall.hireId) ? "" : current.pmCall.hireId,
              },
            });
          }}
        />
        <Button
          variant="primary"
          className="disabled:opacity-40"
          disabled={templates.length === 0 || unsent === 0}
          onClick={() => {
            const current = getSendingSnapshot();
            if (!current.pmCall.pmEmail.includes("@")) {
              setNotice("Enter the project manager’s email.");
              return;
            }
            if (!current.pmCall.callLink.trim().startsWith("http")) {
              setNotice("Enter the project manager call link, including https://.");
              return;
            }
            if (templates.length === 0) {
              setNotice("Add a project-manager template first.");
              return;
            }
            if (!current.hires.some(stillToSend)) {
              setNotice("Every address in this step has already been sent or declined.");
              return;
            }
            setAskRecruiter(true);
          }}
        >
          {sendAllLabel(unsent)}
        </Button>
        </div>
        {notice && <p className="text-sm text-ax-navy">{notice}</p>}
      </div>
      {askRecruiter && (
        <RecruiterNameDialog
          key={`${state.delivery}|${state.gmailAccountId}|${state.smtpAccountId}|${state.gmailAccounts.length}|${state.smtpAccounts.length}`}
          initial={senderFromState(state)}
          onCancel={() => setAskRecruiter(false)}
          onConfirm={async (details, report) => {
            const current = getSendingSnapshot();
            const pmName = details.pmName.trim() || current.pmCall.pmName.trim();
            if (!pmName) {
              throw new Error("Add a project manager name on the Courier account, or enter one on this step.");
            }
            const stamped = stampUnsent(
              current.hires,
              templatesForStep(4),
              {
                recruiter_name: details.recruiterName,
                company: details.companyName,
                pm_name: pmName,
                pm_email: current.pmCall.pmEmail.trim(),
                call_link: current.pmCall.callLink.trim(),
              },
              {
                recruiterName: details.recruiterName,
                companyName: details.companyName,
                senderEmail: details.senderEmail,
                callLink: current.pmCall.callLink.trim(),
                pmName,
                pmEmail: current.pmCall.pmEmail.trim(),
              },
            );
            const { people, notice } = await commitPeople(current.hires, stamped, details, report, (next) => {
              saveSending({ ...current, ...savedSender(details), hires: next });
            });
            saveSending({ ...current, ...savedSender(details), hires: people });
            setNotice(notice);
            setAskRecruiter(false);
          }}
        />
      )}
      {review && (
        <SentEmailDialog
          email={review.email}
          subject={review.subject}
          body={review.body}
          fields={review.fields}
          onClose={() => setReview(null)}
        />
      )}
      {declineTarget && (
        <DeclineNoteDialog
          email={declineTarget.email}
          note={declineTarget.note}
          alreadyDeclined={declineTarget.declined}
          onCancel={() => setDeclineTarget(null)}
          onSave={saveDecline}
          onClear={clearDecline}
        />
      )}
    </div>
  );
}

const DELIVERY_OPTIONS = [
  { id: "gmail", label: "Gmail" },
  { id: "smtp", label: "SMTP" },
] as const;

function AccountChoices({
  label,
  empty,
  options,
  selectedId,
  onSelect,
}: {
  label: string;
  empty: string;
  options: { id: string; title: string; detail: string }[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <fieldset>
      <legend className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">{label}</legend>
      {options.length === 0 ? (
        <p className="mt-1.5 text-sm text-ax-muted">{empty}</p>
      ) : (
        <div className="mt-1.5 space-y-1">
          {options.map((option) => {
            const selected = option.id === selectedId;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-3 text-left ${
                  selected ? "bg-ax-navy text-white" : "bg-[#f7fafc] text-ax-ink ring-1 ring-ax-line hover:bg-white"
                }`}
                onClick={() => onSelect(option.id)}
              >
                <span className="min-w-0 truncate text-sm font-semibold">{option.title}</span>
                <span className={`shrink-0 font-mono text-xs ${selected ? "text-[#c5d4e2]" : "text-ax-muted"}`}>
                  {option.detail}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

function startingDelivery(initial: SenderDetails): SenderDetails["delivery"] {
  const gmailReady = initial.gmailAccounts.some((account) => account.verified);
  const smtpReady = initial.smtpAccounts.some((account) => account.verified);
  if (initial.delivery === "smtp" && (smtpReady || !gmailReady)) return "smtp";
  if (gmailReady || !smtpReady) return "gmail";
  return "smtp";
}

function startingAccountId(accounts: { id: string; verified: boolean }[], preferred: string): string {
  if (accounts.some((account) => account.verified && account.id === preferred)) return preferred;
  return accounts.find((account) => account.verified)?.id ?? "";
}

function accountNames(account: { recruiterName?: string; companyName?: string; pmName?: string } | undefined) {
  return {
    recruiterName: account?.recruiterName?.trim() ?? "",
    companyName: account?.companyName?.trim() ?? "",
    pmName: account?.pmName?.trim() ?? "",
  };
}

function SendProgressBar({
  delivery,
  account,
  recruiterName,
  companyName,
  pmName,
  done,
  total,
  email,
}: {
  delivery: SenderDetails["delivery"];
  account: string;
  recruiterName: string;
  companyName: string;
  pmName: string;
  done: number;
  total: number;
  email: string;
}) {
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const batches = Math.max(1, Math.ceil(Math.max(total, 1) / SEND_BATCH_LIMIT));
  const batch =
    total > 0 ? Math.min(batches, Math.floor((Math.max(done, 1) - 1) / SEND_BATCH_LIMIT) + 1) : 1;
  const details = [recruiterName, companyName, pmName].filter(Boolean).join(" · ");
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-valuemin={0}
      aria-valuemax={total > 0 ? total : undefined}
      aria-valuenow={total > 0 ? done : undefined}
      className="fixed inset-x-0 top-0 z-[80] border-b border-[#12304d] bg-ax-navy text-white shadow-[0_12px_30px_rgba(8,22,43,0.28)]"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-3 sm:px-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.08em] text-[#7eb6dc] uppercase">Sending</p>
            <p className="truncate text-sm font-semibold">
              {delivery === "gmail" ? "Gmail" : "SMTP"}
              {account ? ` · ${account}` : ""}
            </p>
          </div>
          <p className="shrink-0 text-sm font-semibold tabular-nums">{total > 0 ? `${done}/${total}` : "Starting"}</p>
        </div>
        <p className="truncate text-xs text-[#c5d4e2]">
          {details || "Sender details"}
          {email ? ` · ${email}` : ""}
          {total > SEND_BATCH_LIMIT ? ` · Batch ${batch} of ${batches}` : ""}
        </p>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
          <div className="h-full bg-[#7eb6dc] transition-[width] duration-200" style={{ width: `${percent}%` }} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

function RecruiterNameDialog({
  initial,
  onCancel,
  onConfirm,
}: {
  initial: SenderDetails;
  onCancel: () => void;
  onConfirm: (details: SenderDetails, report: SendProgress) => Promise<void>;
}) {
  const verifiedGmail = initial.gmailAccounts.filter((account) => account.verified);
  const verifiedSmtp = initial.smtpAccounts.filter((account) => account.verified);
  const initialDelivery = startingDelivery(initial);
  const initialGmailId = startingAccountId(initial.gmailAccounts, initial.gmailAccountId);
  const initialSmtpId = startingAccountId(initial.smtpAccounts, initial.smtpAccountId);
  const openedAccount =
    initialDelivery === "smtp"
      ? verifiedSmtp.find((account) => account.id === initialSmtpId)
      : verifiedGmail.find((account) => account.id === initialGmailId);
  const openedNames = accountNames(openedAccount);
  const [name, setName] = useState(openedNames.recruiterName);
  const [company, setCompany] = useState(openedNames.companyName);
  const [delivery, setDelivery] = useState<SenderDetails["delivery"]>(initialDelivery);
  const [gmailAccountId, setGmailAccountId] = useState(initialGmailId);
  const [smtpAccountId, setSmtpAccountId] = useState(initialSmtpId);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<SendProgressUpdate | null>(null);

  function fillFrom(account: { recruiterName?: string; companyName?: string } | undefined) {
    const names = accountNames(account);
    setName(names.recruiterName);
    setCompany(names.companyName);
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-[#08162b]/50 p-3 sm:items-center sm:p-6 ${sending ? "pt-28" : ""}`}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !sending) onCancel();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="recruiter-name-title"
        className="ax-pop max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-[0_24px_60px_rgba(8,22,43,0.28)]"
        onSubmit={async (event) => {
          event.preventDefault();
          const recruiterName = name.trim();
          const companyName = company.trim();
          if (!recruiterName) {
            setError("Enter the recruiter name.");
            return;
          }
          if (!companyName) {
            setError("Enter the company name.");
            return;
          }
          const gmail = verifiedGmail.find((account) => account.id === gmailAccountId);
          const smtp = verifiedSmtp.find((account) => account.id === smtpAccountId);
          if (delivery === "gmail" && !gmail) {
            setError("Verify a Gmail account under Courier → Managing Gmail.");
            return;
          }
          if (delivery === "smtp" && !smtp) {
            setError("Verify an SMTP account under Courier → Managing SMTP.");
            return;
          }
          const selected = delivery === "gmail" ? gmail : smtp;
          const details: SenderDetails = {
            recruiterName,
            companyName,
            senderEmail: initial.senderEmail,
            delivery,
            gmailAccounts: initial.gmailAccounts,
            smtpAccounts: initial.smtpAccounts,
            gmailAccountId: gmail?.id ?? "",
            smtpAccountId: smtp?.id ?? "",
            gmailAddress: gmail?.address ?? "",
            gmailAppPassword: gmail?.appPassword ?? "",
            smtpHost: smtp?.host ?? "",
            smtpPort: smtp?.port || "587",
            smtpUser: smtp?.user ?? "",
            smtpPassword: smtp?.password ?? "",
            smtpSecure: Boolean(smtp?.secure),
            pmName: accountNames(selected).pmName,
          };
          setSending(true);
          setProgress({ done: 0, total: 0, email: "" });
          setError(null);
          try {
            await onConfirm(details, setProgress);
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not send email.");
            setSending(false);
          }
        }}
      >
        <h3 id="recruiter-name-title" className="text-lg font-semibold text-ax-navy">
          Sender details
        </h3>
        <p className="mt-1 text-sm text-ax-muted">
          These are written into each email that has not been sent yet. Addresses go out 100 at a time through a
          verified Gmail or SMTP account.
        </p>
        <div className="mt-4 space-y-3">
          <Field label="Recruiter name" htmlFor="recruiter-name-input">
            <TextInput
              id="recruiter-name-input"
              value={name}
              autoFocus
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="Company name" htmlFor="company-name-input">
            <TextInput
              id="company-name-input"
              value={company}
              onChange={(event) => setCompany(event.target.value)}
            />
          </Field>
          <fieldset>
            <legend className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
              Send via
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-md bg-[#f7fafc] p-1 ring-1 ring-ax-line">
              {DELIVERY_OPTIONS.map((option) => {
                const selected = delivery === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    className={`min-h-11 rounded-md px-2 text-sm font-semibold ${
                      selected ? "bg-ax-navy text-white" : "text-ax-ink hover:bg-white"
                    }`}
                    onClick={() => {
                      setDelivery(option.id);
                      fillFrom(
                        option.id === "gmail"
                          ? verifiedGmail.find((account) => account.id === gmailAccountId)
                          : verifiedSmtp.find((account) => account.id === smtpAccountId),
                      );
                    }}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          {delivery === "gmail" ? (
            <AccountChoices
              label="Gmail account"
              empty="Verify a Gmail account under Courier → Managing Gmail."
              selectedId={gmailAccountId}
              options={verifiedGmail.map((account) => ({
                id: account.id,
                title: account.address,
                detail: accountNames(account).companyName || "Verified",
              }))}
              onSelect={(id) => {
                setGmailAccountId(id);
                fillFrom(verifiedGmail.find((account) => account.id === id));
              }}
            />
          ) : (
            <AccountChoices
              label="SMTP account"
              empty="Verify an SMTP account under Courier → Managing SMTP."
              selectedId={smtpAccountId}
              options={verifiedSmtp.map((account) => ({
                id: account.id,
                title: account.user,
                detail: accountNames(account).companyName || `${account.host}:${account.port}`,
              }))}
              onSelect={(id) => {
                setSmtpAccountId(id);
                fillFrom(verifiedSmtp.find((account) => account.id === id));
              }}
            />
          )}
        </div>
        {error && (
          <p className="mt-3 text-sm font-medium text-[#b42318]" role="alert">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={sending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            disabled={sending || (delivery === "gmail" ? verifiedGmail.length === 0 : verifiedSmtp.length === 0)}
          >
            {sending ? "Sending…" : "Send"}
          </Button>
        </div>
      </form>
      {sending && progress && (
        <SendProgressBar
          delivery={delivery}
          account={
            delivery === "gmail"
              ? (verifiedGmail.find((account) => account.id === gmailAccountId)?.address ?? "")
              : (verifiedSmtp.find((account) => account.id === smtpAccountId)?.user ?? "")
          }
          recruiterName={name.trim()}
          companyName={company.trim()}
          pmName={
            delivery === "gmail"
              ? accountNames(verifiedGmail.find((account) => account.id === gmailAccountId)).pmName
              : accountNames(verifiedSmtp.find((account) => account.id === smtpAccountId)).pmName
          }
          done={progress.done}
          total={progress.total}
          email={progress.email}
        />
      )}
    </div>
  );
}

function SentEmailDialog({
  email,
  subject,
  body,
  fields,
  onClose,
}: {
  email: string;
  subject: string | null;
  body: string | null;
  fields: ReviewField[];
  onClose: () => void;
}) {
  const sent = Boolean(subject && body);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#08162b]/50 p-3 sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sent-email-title"
        className="ax-pop max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-[0_24px_60px_rgba(8,22,43,0.28)] sm:p-6"
      >
        <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
          Sent email
        </p>
        <h3 id="sent-email-title" className="mt-2 text-lg font-semibold text-ax-navy">
          {email}
        </h3>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          {fields.map((field) => (
            <div key={field.label} className="min-w-0">
              <dt className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
                {field.label}
              </dt>
              <dd className="mt-1 break-all text-sm text-ax-navy">{field.value || "—"}</dd>
            </div>
          ))}
        </dl>
        {sent ? (
          <>
            <p className="mt-5 text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
              Subject
            </p>
            <p className="mt-2 text-sm font-medium text-ax-navy">{subject}</p>
            <p className="mt-5 text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
              Body
            </p>
            <pre className="mt-2 text-sm leading-7 whitespace-pre-wrap text-ax-ink">{body}</pre>
          </>
        ) : (
          <p className="mt-4 text-sm text-ax-muted">This address has not been sent yet.</p>
        )}
        <div className="mt-6 flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}