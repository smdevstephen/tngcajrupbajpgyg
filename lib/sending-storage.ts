import { beginSync, persist, registerApplier } from "@/lib/client-sync";

export type SentDetails = {
  recruiterName: string;
  companyName: string;
  senderEmail: string;
  applicationUrl?: string;
  callLink?: string;
  pmName?: string;
  pmEmail?: string;
};

export type RecruitingCandidate = {
  id: string;
  name: string;
  email: string;
  sentAt: string | null;
  templateId: string | null;
  sentSubject: string | null;
  sentBody: string | null;
  sentDetails: SentDetails | null;
  declined: boolean;
  declineNote: string;
};

export type Applicant = {
  id: string;
  name: string;
  email: string;
  sourceId: string;
  sentAt: string | null;
  templateId: string | null;
  sentSubject: string | null;
  sentBody: string | null;
  sentDetails: SentDetails | null;
  declined: boolean;
  declineNote: string;
};

export type SubmittedCandidate = {
  id: string;
  name: string;
  email: string;
  sentAt: string | null;
  templateId: string | null;
  sentSubject: string | null;
  sentBody: string | null;
  sentDetails: SentDetails | null;
  declined: boolean;
  declineNote: string;
};

export type ScheduleDraft = {
  candidateId: string;
  callLink: string;
  date: string;
  time: string;
  timezone: string;
};

export type HiredDeveloper = {
  id: string;
  name: string;
  email: string;
  sentAt: string | null;
  templateId: string | null;
  sentSubject: string | null;
  sentBody: string | null;
  sentDetails: SentDetails | null;
  declined: boolean;
  declineNote: string;
};

export type PmCallDraft = {
  hireId: string;
  pmName: string;
  pmEmail: string;
  callLink: string;
  date: string;
  time: string;
  timezone: string;
};

export type DeliveryMethod = "gmail" | "smtp";

export type AccountIdentity = {
  recruiterName: string;
  companyName: string;
  pmName: string;
};

export type GmailAccount = AccountIdentity & {
  id: string;
  address: string;
  appPassword: string;
  verified: boolean;
};

export type SmtpAccount = AccountIdentity & {
  id: string;
  host: string;
  port: string;
  user: string;
  password: string;
  secure: boolean;
  verified: boolean;
};

export function readAccountIdentity(row: {
  recruiterName?: unknown;
  companyName?: unknown;
  pmName?: unknown;
}): AccountIdentity {
  const value = (item: unknown) => (typeof item === "string" ? item.trim() : "");
  return {
    recruiterName: value(row.recruiterName),
    companyName: value(row.companyName),
    pmName: value(row.pmName),
  };
}

export type SendingState = {
  recruiterName: string;
  companyName: string;
  senderEmail: string;
  delivery: DeliveryMethod;
  gmailAccounts: GmailAccount[];
  gmailAccountId: string;
  gmailAddress: string;
  gmailAppPassword: string;
  smtpAccounts: SmtpAccount[];
  smtpAccountId: string;
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPassword: string;
  smtpSecure: boolean;
  applicationUrl: string;
  schedule: ScheduleDraft;
  prospects: RecruitingCandidate[];
  applicants: Applicant[];
  candidates: SubmittedCandidate[];
  hires: HiredDeveloper[];
  pmCall: PmCallDraft;
};

const EMPTY_PM_CALL: PmCallDraft = {
  hireId: "",
  pmName: "",
  pmEmail: "",
  callLink: "",
  date: "",
  time: "",
  timezone: "UTC",
};

const EMPTY: SendingState = {
  recruiterName: "",
  companyName: "",
  senderEmail: "",
  delivery: "gmail",
  gmailAccounts: [],
  gmailAccountId: "",
  gmailAddress: "",
  gmailAppPassword: "",
  smtpAccounts: [],
  smtpAccountId: "",
  smtpHost: "",
  smtpPort: "587",
  smtpUser: "",
  smtpPassword: "",
  smtpSecure: false,
  applicationUrl: "",
  schedule: { candidateId: "", callLink: "", date: "", time: "", timezone: "UTC" },
  prospects: [],
  applicants: [],
  candidates: [],
  hires: [],
  pmCall: EMPTY_PM_CALL,
};

const listeners = new Set<() => void>();
let cachedState: SendingState = EMPTY;

function notify() {
  listeners.forEach((listener) => listener());
}

registerApplier((payload) => {
  cachedState = payload.sending;
  notify();
});

export function subscribeSending(onChange: () => void): () => void {
  listeners.add(onChange);
  beginSync();
  return () => listeners.delete(onChange);
}

export function getSendingServerSnapshot(): SendingState {
  return EMPTY;
}

export function getSendingSnapshot(): SendingState {
  return cachedState;
}

export function saveSending(next: SendingState): void {
  cachedState = next;
  notify();
  persist({ sending: next });
}

export function createProspectId(): string {
  return `prospect-${crypto.randomUUID().slice(0, 8)}`;
}

export function createCandidateId(): string {
  return `cand-${crypto.randomUUID().slice(0, 8)}`;
}

export function createHireId(): string {
  return `hire-${crypto.randomUUID().slice(0, 8)}`;
}

export function createGmailAccountId(): string {
  return `gmail-${crypto.randomUUID().slice(0, 8)}`;
}

export function createSmtpAccountId(): string {
  return `smtp-${crypto.randomUUID().slice(0, 8)}`;
}