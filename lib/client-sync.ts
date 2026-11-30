import { TEMPLATE_SET_VERSION } from "@/data/default-recruiting-templates";
import type { SendingState } from "@/lib/sending-storage";
import type { EmailTemplate } from "@/lib/types/email-template";

const TEMPLATES_KEY = "email-sender-bot:templates";
const TEMPLATES_VERSION_KEY = "email-sender-bot:templates-version";
const SENDING_KEY = "email-sender-bot:sending";

export type AppPayload = {
  templates: EmailTemplate[];
  sending: SendingState;
};

type Applier = (payload: AppPayload) => void;

const appliers: Applier[] = [];
let latest: AppPayload | null = null;
let dirty = false;
let started = false;
let queue: Promise<void> = Promise.resolve();

function enqueue(task: () => Promise<void>) {
  queue = queue.then(task, task);
}

export function registerApplier(apply: Applier) {
  appliers.push(apply);
  if (latest) apply(latest);
}

export function markDirty() {
  dirty = true;
}

export function beginSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  enqueue(pull);
}

async function request(method: "GET" | "PUT", body?: unknown): Promise<AppPayload> {
  const response = await fetch("/api/state", {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    throw new Error(`Could not ${method === "GET" ? "load" : "save"} the database.`);
  }
  return (await response.json()) as AppPayload;
}

function readLocal(): Partial<AppPayload> | null {
  try {
    const partial: Partial<AppPayload> = {};
    const version = window.localStorage.getItem(TEMPLATES_VERSION_KEY);
    const templatesRaw = window.localStorage.getItem(TEMPLATES_KEY);
    const sendingRaw = window.localStorage.getItem(SENDING_KEY);
    if (templatesRaw && version === TEMPLATE_SET_VERSION) {
      const templates = JSON.parse(templatesRaw) as EmailTemplate[];
      if (Array.isArray(templates) && templates.length > 0) partial.templates = templates;
    }
    if (sendingRaw) {
      partial.sending = JSON.parse(sendingRaw) as SendingState;
    }
    if (!partial.templates && !partial.sending) return null;
    return partial;
  } catch {
    return null;
  }
}

function clearLocal() {
  window.localStorage.removeItem(TEMPLATES_KEY);
  window.localStorage.removeItem(TEMPLATES_VERSION_KEY);
  window.localStorage.removeItem(SENDING_KEY);
}

async function pull() {
  try {
    const local = readLocal();
    if (local) {
      await request("PUT", local);
      clearLocal();
    }
    if (dirty) return;
    latest = await request("GET");
    if (dirty) return;
    for (const apply of appliers) apply(latest);
  } catch (error) {
    console.error(error);
  }
}

export function persist(partial: Partial<AppPayload>) {
  markDirty();
  enqueue(async () => {
    try {
      await request("PUT", partial);
    } catch (error) {
      console.error(error);
    }
  });
}

export function whenPersisted(): Promise<void> {
  return queue;
}
