"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { estimateRemainingMs, formatRemaining } from "@/lib/send-interval";
import {
  getBackgroundSendServerSnapshot,
  getBackgroundSendSnapshot,
  pauseBackgroundSend,
  resumeBackgroundSend,
  stopBackgroundBatch,
  stopBackgroundSend,
  subscribeBackgroundSend,
  type BackgroundItemStatus,
  type BackgroundSendItem,
} from "@/lib/background-send";

const STATUS_LABEL: Record<BackgroundItemStatus, string> = {
  queued: "Queued",
  waiting: "Waiting",
  sending: "Sending",
  sent: "Sent",
  failed: "Failed",
  skipped: "Skipped",
  stopped: "Stopped",
};

function canStop(status: BackgroundItemStatus) {
  return status === "queued" || status === "waiting";
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}

function ResumeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
    </svg>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  tone,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone: "navy" | "light" | "danger";
}) {
  const toneClass =
    tone === "navy"
      ? "text-[#7eb6dc] hover:bg-white/10"
      : tone === "danger"
        ? "bg-white text-[#b42318] ring-[0.5px] ring-[#f3c7c3] hover:bg-[#fff5f4]"
        : "bg-white text-ax-ink ring-[0.5px] ring-ax-line hover:bg-[#f4f8fb]";
  const icon = label === "Resume" ? <ResumeIcon /> : label === "Pause" ? <PauseIcon /> : <StopIcon />;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl transition disabled:cursor-not-allowed disabled:opacity-40 ${toneClass}`}
    >
      {icon}
    </button>
  );
}

function sendBatches(items: BackgroundSendItem[]) {
  const groups: { id: string; items: BackgroundSendItem[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.id === item.batchId) last.items.push(item);
    else groups.push({ id: item.batchId, items: [item] });
  }
  return groups;
}

function useNow(active: boolean) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

function WaitLabel({ until, email }: { until: number; email: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [until]);
  const seconds = now === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
  return (
    <>
      {`Waiting ${seconds}s`}
      {email ? ` · ${email}` : ""}
    </>
  );
}

export function BackgroundSendBar() {
  const job = useSyncExternalStore(
    subscribeBackgroundSend,
    getBackgroundSendSnapshot,
    getBackgroundSendServerSnapshot,
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const now = useNow(Boolean(job && job.phase !== "done" && job.phase !== "paused"));
  useEffect(() => {
    if (!job) {
      setOpen(false);
      setQuery("");
    }
  }, [job]);
  if (!job) return null;
  const clock = job.paused && job.pausedAt ? job.pausedAt : now;
  const estimate =
    job.phase === "done" ? "" : formatRemaining(estimateRemainingMs(job.items, job.waitUntil, clock));
  const canPause = job.items.some((item) => item.status === "queued" || item.status === "waiting");
  const percent = job.total > 0 ? Math.min(100, Math.round((job.done / job.total) * 100)) : 0;
  const details = [job.recruiterName, job.companyName, job.pmName].filter(Boolean).join(" · ");
  const status =
    job.phase === "done"
      ? job.notice
      : job.phase === "paused"
        ? ["Paused", job.email].filter(Boolean).join(" · ")
        : job.phase === "waiting" && job.waitUntil
          ? null
          : [details || "Sender details", job.email].filter(Boolean).join(" · ");
  const needle = query.trim().toLowerCase();
  const batches = sendBatches(job.items)
    .map((batch, index) => ({
      ...batch,
      number: index + 1,
      visible: needle ? batch.items.filter((item) => item.email.toLowerCase().includes(needle)) : batch.items,
    }))
    .filter((batch) => batch.visible.length > 0);

  return (
    <div className="sticky top-0 z-[80] border-b border-[#12304d] bg-ax-navy text-white shadow-[0_12px_30px_rgba(8,22,43,0.28)]">
      <div
        role="status"
        aria-live="polite"
        aria-valuemin={0}
        aria-valuemax={job.total > 0 ? job.total : undefined}
        aria-valuenow={job.total > 0 ? job.done : undefined}
        className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-3 sm:px-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.08em] text-[#7eb6dc] uppercase">
              {job.phase === "done" ? "Send finished" : job.phase === "paused" ? "Paused" : job.phase === "waiting" ? "Waiting" : "Sending"}
            </p>
            <p className="truncate text-sm font-semibold">
              {job.delivery === "gmail" ? "Gmail" : "SMTP"}
              {job.account ? ` · ${job.account}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <div className="flex items-center gap-2">
              <IconButton
                label={job.paused ? "Resume" : "Pause"}
                tone="navy"
                disabled={!job.paused && !canPause}
                onClick={() => (job.paused ? resumeBackgroundSend() : pauseBackgroundSend())}
              />
              <button
                type="button"
                className="rounded-md px-2 py-1 text-xs font-semibold text-[#7eb6dc] hover:bg-white/10"
                onClick={() => setOpen(true)}
              >
                Show more
              </button>
              <p className="text-sm font-semibold tabular-nums">
                {job.total > 0 ? `${job.done}/${job.total}` : "Starting"}
              </p>
            </div>
            {estimate ? <p className="text-xs font-semibold text-[#9ec9e8]">{estimate}</p> : null}
          </div>
        </div>
        <p className="truncate text-xs text-[#c5d4e2]">
          {job.phase === "waiting" && job.waitUntil ? (
            <WaitLabel until={job.waitUntil} email={job.email} />
          ) : (
            status
          )}
        </p>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
          <div className="h-full bg-[#7eb6dc] transition-[width] duration-200" style={{ width: `${percent}%` }} />
        </div>
      </div>
      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-end justify-center bg-[#08162b]/50 p-3 sm:items-center sm:p-6"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="send-progress-title"
              className="ax-pop flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white text-ax-ink shadow-[0_24px_60px_rgba(8,22,43,0.28)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ax-line px-5 py-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
                    Sending progress
                  </p>
                  <h3 id="send-progress-title" className="mt-1 text-lg font-semibold text-ax-navy">
                    {job.done}/{job.total}
                  </h3>
                  {estimate ? <p className="mt-1 text-sm text-ax-muted">{estimate}</p> : null}
                </div>
                <div className="flex gap-2">
                  <IconButton
                    label={job.paused ? "Resume" : "Pause"}
                    tone="light"
                    disabled={!job.paused && !canPause}
                    onClick={() => (job.paused ? resumeBackgroundSend() : pauseBackgroundSend())}
                  />
                  <Button variant="secondary" onClick={() => setOpen(false)}>
                    Close
                  </Button>
                </div>
              </div>
              <div className="border-b border-ax-line px-5 py-3">
                <label htmlFor="send-progress-search" className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
                  Search emails
                </label>
                <input
                  id="send-progress-search"
                  type="search"
                  value={query}
                  placeholder="Search by email"
                  className="mt-1.5 w-full rounded-xl bg-white px-3 py-2 text-sm text-ax-ink shadow-[0_4px_14px_rgba(8,22,43,0.04)] ring-[0.5px] ring-ax-line outline-none placeholder:text-[#8aa0b2] focus:ring-2 focus:ring-ax-blue"
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <div className="space-y-4 overflow-auto px-5 py-4">
                {batches.length === 0 && (
                  <p className="rounded-md border border-dashed border-ax-line px-3 py-8 text-center text-sm text-ax-muted">
                    No emails match.
                  </p>
                )}
                {batches.map((batch) => {
                  const first = batch.items[0];
                  const sender = [first.recruiterName, first.companyName, first.pmName].filter(Boolean).join(" · ");
                  const done = batch.items.filter((item) => !canStop(item.status) && item.status !== "sending").length;
                  const stoppable = batch.items.some((item) => canStop(item.status));
                  return (
                    <section key={batch.id} className="overflow-hidden rounded-xl border border-ax-line">
                      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#f7fafc] px-3 py-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
                            Send all {batch.number}
                          </p>
                          <p className="truncate text-sm font-semibold text-ax-navy">
                            {first.step}
                            {" · "}
                            {first.delivery === "gmail" ? "Gmail" : "SMTP"}
                            {first.account ? ` · ${first.account}` : ""}
                          </p>
                          <p className="truncate text-xs text-ax-muted">
                            {sender || "Sender details"}
                            {" · "}
                            {done}/{batch.items.length}
                            {batch.visible.length === batch.items.length ? "" : ` · showing ${batch.visible.length}`}
                          </p>
                        </div>
                        <IconButton
                          label="Stop all"
                          tone="danger"
                          disabled={!stoppable}
                          onClick={() => stopBackgroundBatch(batch.id)}
                        />
                      </div>
                      <div className="overflow-auto">
                        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                          <thead>
                            <tr className="border-b border-ax-line text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
                              <th className="px-3 py-2 font-semibold">Email</th>
                              <th className="px-3 py-2 font-semibold">Step</th>
                              <th className="px-3 py-2 font-semibold">Type</th>
                              <th className="px-3 py-2 font-semibold">Account</th>
                              <th className="px-3 py-2 font-semibold">Sender</th>
                              <th className="px-3 py-2 font-semibold">Status</th>
                              <th className="px-3 py-2 font-semibold">
                                <span className="sr-only">Stop</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {batch.visible.map((item) => {
                              const rowSender = [item.recruiterName, item.companyName, item.pmName]
                                .filter(Boolean)
                                .join(" · ");
                              return (
                                <tr key={`${item.batchId}:${item.key}`} className="border-b border-ax-line last:border-b-0">
                                  <td className="max-w-[220px] truncate px-3 py-2 font-semibold text-ax-navy">{item.email}</td>
                                  <td className="px-3 py-2">{item.step}</td>
                                  <td className="px-3 py-2">{item.delivery === "gmail" ? "Gmail" : "SMTP"}</td>
                                  <td className="max-w-[180px] truncate px-3 py-2">{item.account}</td>
                                  <td className="max-w-[220px] truncate px-3 py-2">{rowSender || "Sender details"}</td>
                                  <td className="px-3 py-2">
                                    {STATUS_LABEL[item.status]}
                                    {item.error ? (
                                      <span className="mt-1 block text-xs text-[#b42318]">{item.error}</span>
                                    ) : null}
                                  </td>
                                  <td className="px-3 py-2 text-right">
                                    {canStop(item.status) ? (
                                      <IconButton
                                        label="Stop"
                                        tone="danger"
                                        onClick={() => stopBackgroundSend(item.key)}
                                      />
                                    ) : null}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
