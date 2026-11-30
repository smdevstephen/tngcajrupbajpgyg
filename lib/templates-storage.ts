import { DEFAULT_RECRUITING_TEMPLATES } from "@/data/default-recruiting-templates";
import { beginSync, persist, registerApplier } from "@/lib/client-sync";
import type { EmailTemplate } from "@/lib/types/email-template";

const listeners = new Set<() => void>();
let cachedSnapshot: EmailTemplate[] = DEFAULT_RECRUITING_TEMPLATES;

function notify() {
  listeners.forEach((listener) => listener());
}

registerApplier((payload) => {
  cachedSnapshot = payload.templates;
  notify();
});

export function subscribeTemplates(onChange: () => void): () => void {
  listeners.add(onChange);
  beginSync();
  return () => listeners.delete(onChange);
}

export function getTemplatesServerSnapshot(): EmailTemplate[] {
  return DEFAULT_RECRUITING_TEMPLATES;
}

export function getTemplatesSnapshot(): EmailTemplate[] {
  return cachedSnapshot;
}

export function loadTemplates(): EmailTemplate[] {
  return cachedSnapshot;
}

export function saveTemplates(templates: EmailTemplate[]): void {
  cachedSnapshot = templates;
  notify();
  persist({ templates });
}

export function createTemplateId(): string {
  return `tpl-${crypto.randomUUID().slice(0, 8)}`;
}

export function resetTemplatesToDefaults(): EmailTemplate[] {
  const fresh = DEFAULT_RECRUITING_TEMPLATES.map((template) => ({ ...template }));
  saveTemplates(fresh);
  return fresh;
}
