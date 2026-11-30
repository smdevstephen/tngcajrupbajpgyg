"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { DEFAULT_RECRUITING_TEMPLATES } from "@/data/default-recruiting-templates";
import {
  TEMPLATE_STEPS,
  type EmailTemplate,
  type TemplateStep,
} from "@/lib/types/email-template";
import {
  createTemplateId,
  getTemplatesServerSnapshot,
  getTemplatesSnapshot,
  saveTemplates,
  subscribeTemplates,
} from "@/lib/templates-storage";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";

type Draft = Pick<
  EmailTemplate,
  "name" | "subject" | "body" | "category" | "description" | "step"
>;

const STEP_SAMPLES: Record<
  TemplateStep,
  Pick<Draft, "name" | "subject" | "body" | "category">
> = {
  1: {
    name: "Expert sample — execution gate",
    category: "Execution",
    subject: "Senior Blockchain Developer — the gate before any signature",
    body: `{{company}} needs a Senior Blockchain Developer who will make “the arbitrage bot is not trading” a property of the code. A strategy may compute a decision. It may not sign unless one gate allows it, and a new module that can sign beside that gate is a defect.

Say how you would represent an attempt that was refused, so a later reader can tell a refusal from a miss. That is the level of the work.

{{recruiter_name}}`,
  },
  2: {
    name: "Expert sample — application",
    category: "Application",
    subject: "Submit one decision, fully specified",
    body: `You replied to the recruiting note. The application is here:

{{application_url}}

Follow one decision until {{company}} could either sign it or refuse it. Name which inputs were allowed to be stale, what blocked the signature, and what record would remain. The bot is not trading. Do not describe results that never happened.

{{recruiter_name}}`,
  },
  3: {
    name: "Expert sample — technical call",
    category: "Technical call",
    subject: "Technical call — replay one refusal",
    body: `You replied to the application email. Book the technical hour:

{{call_link}}

We will replay one refusal. What was proposed, which check stopped it, and what would have been signed if that check had been skipped. {{company}} will interrupt where the replay invents a state. The bot is not trading. The hour is whether you notice that before a system would.

{{recruiter_name}}`,
  },
  4: {
    name: "Expert sample — project manager",
    category: "Project manager",
    subject: "You are hired — {{pm_name}} will write the halt rule",
    body: `You are hired. The bot is not trading. Book {{pm_name}} ({{pm_email}}):

{{call_link}}

Leave the call with a written halt rule: which change {{company}} cannot ship, who can stop it without finding you, and what happens to a signature that would already be in flight. A call that ends without that rule has not started the work.

{{recruiter_name}}`,
  },
};

const EMPTY_DRAFT: Draft = {
  name: "",
  subject: "",
  body: "",
  category: "Custom",
  description: "",
  step: 1,
};

function extractPlaceholders(text: string): string[] {
  const matches = text.matchAll(/\{\{\s*(\w+)\s*\}\}/g);
  const set = new Set<string>();
  for (const m of matches) set.add(m[1]);
  return [...set].sort();
}

function toDraft(template: EmailTemplate): Draft {
  return {
    name: template.name,
    subject: template.subject,
    body: template.body,
    category: template.category,
    description: template.description,
    step: template.step ?? 1,
  };
}

export function TemplateManager() {
  const templates = useSyncExternalStore(
    subscribeTemplates,
    getTemplatesSnapshot,
    getTemplatesServerSnapshot,
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    DEFAULT_RECRUITING_TEMPLATES[0]?.id ?? null,
  );
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Draft>(() =>
    DEFAULT_RECRUITING_TEMPLATES[0]
      ? toDraft(DEFAULT_RECRUITING_TEMPLATES[0])
      : EMPTY_DRAFT,
  );
  const [isCreating, setIsCreating] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [step, setStep] = useState<TemplateStep>(1);
  const [modalOpen, setModalOpen] = useState(false);

  const selected = useMemo(() => {
    const found = templates.find((t) => t.id === selectedId);
    if (found && (found.step ?? 1) === step) return found;
    return templates.find((t) => (t.step ?? 1) === step) ?? null;
  }, [templates, selectedId, step]);

  const pickTemplate = useCallback((template: EmailTemplate) => {
    setIsCreating(false);
    setSelectedId(template.id);
    setDraft(toDraft(template));
    setValidationError(null);
  }, []);

  const openEditor = useCallback((template: EmailTemplate) => {
    setIsCreating(false);
    setSelectedId(template.id);
    setDraft(toDraft(template));
    setValidationError(null);
    setStep(template.step ?? 1);
    setModalOpen(true);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if ((t.step ?? 1) !== step) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q)
      );
    });
  }, [templates, query, step]);

  const persist = useCallback((next: EmailTemplate[]) => {
    saveTemplates(next);
  }, []);

  const handleSave = () => {
    if (!draft.name.trim() || !draft.subject.trim() || !draft.body.trim()) {
      setValidationError("Name, subject, and body are required.");
      return;
    }
    setValidationError(null);
    const placeholders = [
      ...new Set([
        ...extractPlaceholders(draft.subject),
        ...extractPlaceholders(draft.body),
      ]),
    ].sort();
    const updatedAt = new Date().toISOString();

    if (isCreating) {
      const created: EmailTemplate = {
        id: createTemplateId(),
        ...draft,
        placeholders,
        updatedAt,
      };
      persist([created, ...templates]);
      pickTemplate(created);
      setModalOpen(false);
    } else if (selected) {
      persist(
        templates.map((t) =>
          t.id === selected.id
            ? { ...t, ...draft, placeholders, updatedAt }
            : t,
        ),
      );
      setModalOpen(false);
    }

    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 2000);
  };

  const handleNew = (targetStep: TemplateStep = step) => {
    const sample = STEP_SAMPLES[targetStep];
    setStep(targetStep);
    setIsCreating(true);
    setSelectedId(null);
    setDraft({
      ...EMPTY_DRAFT,
      name: sample.name,
      subject: sample.subject,
      body: sample.body,
      category: sample.category,
      description: "Started from the expert sample for this step.",
      step: targetStep,
    });
    setValidationError(null);
    setModalOpen(true);
  };

  const handleDelete = () => {
    if (!selected || selected.isDefault) return;
    const next = templates.filter((t) => t.id !== selected.id);
    persist(next);
    const first = next[0];
    if (first) pickTemplate(first);
    else {
      setSelectedId(null);
      setIsCreating(false);
    }
    setModalOpen(false);
  };

  const handleDuplicate = () => {
    if (!selected) return;
    const copy: EmailTemplate = {
      ...selected,
      id: createTemplateId(),
      name: `${selected.name} (copy)`,
      isDefault: false,
      updatedAt: new Date().toISOString(),
    };
    persist([copy, ...templates]);
    pickTemplate(copy);
  };

  return (
    <div className="min-w-0 space-y-4">
      <p className="text-sm text-ax-muted">
        <span className="font-semibold text-ax-navy">{filtered.length}</span> in this step
        · <span className="font-semibold text-ax-navy">{templates.length}</span> total
      </p>

      {validationError && (
        <p
          className="rounded-md bg-[#fff5f4] px-3 py-2 text-sm font-medium text-[#b42318] ring-1 ring-[#f3c7c3]"
          role="alert"
        >
          {validationError}
        </p>
      )}

      <div className="flex flex-col gap-3 border-b border-ax-line sm:flex-row sm:items-end sm:justify-between">
        <div className="flex gap-1 overflow-x-auto" role="tablist" aria-label="Template steps">
          {TEMPLATE_STEPS.map((item) => {
            const count = templates.filter((t) => (t.step ?? 1) === item.id).length;
            const selectedStep = step === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selectedStep}
                title={item.audience}
                className={`min-h-11 shrink-0 border-b-2 px-4 text-sm font-semibold ${
                  selectedStep
                    ? "border-ax-blue text-ax-navy"
                    : "border-transparent text-ax-muted hover:text-ax-navy"
                }`}
                onClick={() => {
                  setStep(item.id);
                  const first = templates.find((t) => (t.step ?? 1) === item.id);
                  if (first) pickTemplate(first);
                  else setIsCreating(false);
                }}
              >
                {item.label}
                <span className="ml-2 text-xs">{count}</span>
              </button>
            );
          })}
        </div>
        <Button variant="primary" className="mb-2 shrink-0 text-xs" onClick={() => handleNew(step)}>
          + Add template
        </Button>
      </div>
      <p className="text-sm text-ax-muted">
        {TEMPLATE_STEPS.find((item) => item.id === step)?.audience} Double-click a title to edit.
      </p>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] lg:items-start">
        <aside className="flex max-h-[70vh] flex-col gap-2 overflow-hidden rounded-md border border-ax-line bg-[#f7fafc] p-3">
          <TextInput
            type="search"
            placeholder="Search templates…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search templates"
            className="!mt-0 shrink-0"
          />
          <ul className="scroll-touch min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
            {filtered.map((t) => {
              const active = t.id === selected?.id;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => pickTemplate(t)}
                    onDoubleClick={() => openEditor(t)}
                    className={`w-full rounded-md px-3 py-3 text-left transition ${
                      active ? "bg-white ring-1 ring-ax-blue" : "hover:bg-white"
                    }`}
                  >
                    <span className="block text-sm font-semibold text-ax-navy">{t.name}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ax-muted">
                      <span className="rounded-md bg-[#e6f3fb] px-1.5 py-0.5 font-medium text-ax-blue">
                        {t.category}
                      </span>
                      {t.isDefault && <span>Built-in</span>}
                    </span>
                  </button>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <li className="px-2 py-8 text-center text-sm text-ax-muted">
                No templates in this step.
              </li>
            )}
          </ul>
        </aside>

        <PreviewPanel template={selected} onEdit={openEditor} />
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#08162b]/50 p-3 sm:items-center sm:p-6"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setIsCreating(false);
              setModalOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-template-title"
            className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-md bg-white p-4 shadow-xl sm:p-6"
          >
            <EditorSection
              draft={draft}
              setDraft={setDraft}
              isCreating={isCreating}
              selected={isCreating ? null : selected}
              savedFlash={savedFlash}
              onSave={handleSave}
              onDuplicate={handleDuplicate}
              onDelete={handleDelete}
              onCancelCreate={() => {
                setIsCreating(false);
                setModalOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function PreviewPanel({
  template,
  onEdit,
}: {
  template: EmailTemplate | null;
  onEdit: (template: EmailTemplate) => void;
}) {
  if (!template) {
    return (
      <div className="rounded-md border border-dashed border-ax-line px-6 py-16 text-center text-sm text-ax-muted">
        Select a template to preview it.
      </div>
    );
  }

  return (
    <article className="min-w-0 rounded-md border border-ax-line bg-[#f7fafc] p-5 sm:p-8">
      <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
        Preview
      </p>
      <h3 className="mt-3 text-xl font-semibold text-ax-navy">
        <button
          type="button"
          className="text-left hover:text-ax-blue"
          onDoubleClick={() => onEdit(template)}
        >
          {template.name}
        </button>
      </h3>
      <p className="mt-1 text-xs text-ax-muted">Double-click the title to edit.</p>
      {template.description && (
        <p className="mt-4 max-w-3xl text-sm text-ax-muted">{template.description}</p>
      )}
      <p className="mt-6 text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
        Subject
      </p>
      <p className="mt-2 text-base font-medium text-ax-navy">{template.subject}</p>
      <p className="mt-6 text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
        Body
      </p>
      <pre className="mt-2 text-sm leading-7 whitespace-pre-wrap text-ax-ink">{template.body}</pre>
      {template.placeholders.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-1.5">
          {template.placeholders.map((field) => (
            <code
              key={field}
              className="rounded-md bg-[#e6f3fb] px-2 py-0.5 text-[11px] font-semibold text-ax-blue"
            >
              {`{{${field}}}`}
            </code>
          ))}
        </div>
      )}
    </article>
  );
}

type EditorProps = {
  draft: Draft;
  setDraft: (d: Draft) => void;
  isCreating: boolean;
  selected: EmailTemplate | null;
  savedFlash: boolean;
  onSave: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onCancelCreate: () => void;
};

function EditorSection({
  draft,
  setDraft,
  isCreating,
  selected,
  savedFlash,
  onSave,
  onDuplicate,
  onDelete,
  onCancelCreate,
}: EditorProps) {
  const placeholders = useMemo(
    () =>
      [
        ...new Set([
          ...extractPlaceholders(draft.subject),
          ...extractPlaceholders(draft.body),
        ]),
      ].sort(),
    [draft.subject, draft.body],
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <h3 id="edit-template-title" className="text-sm font-semibold text-ax-navy">
          {isCreating ? "Add template" : "Edit template"}
        </h3>
        <div className="flex flex-wrap gap-2">
          {savedFlash && (
            <span className="flex items-center text-xs font-semibold text-ax-green">
              Saved ✓
            </span>
          )}
          {!isCreating && selected && (
            <>
              <Button variant="secondary" className="text-xs" onClick={onDuplicate}>
                Duplicate
              </Button>
              <Button
                variant="danger"
                className="text-xs"
                onClick={onDelete}
                disabled={selected.isDefault}
                title={
                  selected.isDefault
                    ? "Built-in templates cannot be deleted"
                    : undefined
                }
              >
                Delete
              </Button>
            </>
          )}
          {isCreating && (
            <Button variant="ghost" className="text-xs" onClick={onCancelCreate}>
              Cancel
            </Button>
          )}
          <Button variant="primary" className="hidden text-xs lg:inline-flex" onClick={onSave}>
            Save
          </Button>
        </div>
      </div>

      <Field label="Short description" htmlFor="tpl-description">
        <TextInput
          id="tpl-description"
          value={draft.description}
          onChange={(e) =>
            setDraft({ ...draft, description: e.target.value })
          }
        />
      </Field>

      <Field label="Step" htmlFor="tpl-step">
        <select
          id="tpl-step"
          className="mt-1.5 min-h-11 w-full rounded-md bg-white px-3 text-sm text-ax-ink ring-1 ring-ax-line focus-visible:ring-2 focus-visible:ring-ax-blue focus-visible:outline-none"
          value={draft.step}
          onChange={(event) =>
            setDraft({ ...draft, step: Number(event.target.value) as TemplateStep })
          }
        >
          {TEMPLATE_STEPS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.short} — {item.label}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Template name" htmlFor="tpl-name">
        <TextInput
          id="tpl-name"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </Field>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <Field label="Category" htmlFor="tpl-category">
          <TextInput
            id="tpl-category"
            value={draft.category}
            onChange={(e) => setDraft({ ...draft, category: e.target.value })}
          />
        </Field>
        <Field label="Subject line" htmlFor="tpl-subject">
          <TextInput
            id="tpl-subject"
            value={draft.subject}
            onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
          />
        </Field>
      </div>

      <Field
        label="Body"
        htmlFor="tpl-body"
        hint="Use {{field}} merge tags for personalization."
      >
        <TextArea
          id="tpl-body"
          value={draft.body}
          onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          className="min-h-[min(40vh,280px)]"
        />
      </Field>

      {placeholders.length > 0 && (
        <div className="rounded-md bg-[#f7fafc] px-3 py-2.5 ring-1 ring-ax-line">
          <p className="text-xs font-semibold text-ax-navy">Merge fields</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {placeholders.map((p) => (
              <code
                key={p}
                className="rounded-md bg-[#e6f3fb] px-2 py-0.5 text-[11px] font-semibold text-ax-blue"
              >
                {`{{${p}}}`}
              </code>
            ))}
          </div>
        </div>
      )}

      <div className="sticky bottom-2 z-10 pt-1 lg:static lg:hidden">
        <Button variant="primary" fullWidth onClick={onSave}>
          Save template
        </Button>
      </div>
    </div>
  );
}