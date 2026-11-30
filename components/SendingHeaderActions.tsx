"use client";

import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { clearBackgroundSend } from "@/lib/background-send";
import { getSendingServerSnapshot, getSendingSnapshot, saveSending, subscribeSending } from "@/lib/sending-storage";

const headerButtonClass =
  "inline-flex min-h-10 items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold text-white ring-[0.5px] ring-white/25 transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ax-blue disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white/10";

function progressLabel(person: { sentAt: string | null; declined?: boolean } | undefined) {
  if (!person) return "—";
  if (person.declined) return "Declined";
  return person.sentAt ? "Sent" : "Not sent";
}

function personByEmail<T extends { email: string }>(people: T[], email: string) {
  const needle = email.toLowerCase();
  return people.find((person) => person.email.toLowerCase() === needle);
}

export function RegisteredEmailSearch() {
  const state = useSyncExternalStore(subscribeSending, getSendingSnapshot, getSendingServerSnapshot);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const rows = state.prospects.filter((person) => needle.length === 0 || person.email.toLowerCase().includes(needle));

  return (
    <>
      <button type="button" className={headerButtonClass} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span className="hidden sm:inline">Search registered emails</span>
        <span className="sr-only sm:hidden">Search registered emails</span>
      </button>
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
              aria-labelledby="registered-email-title"
              className="ax-pop flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white text-ax-ink shadow-[0_24px_60px_rgba(8,22,43,0.28)]"
            >
              <div className="flex items-start justify-between gap-3 border-b border-ax-line px-5 py-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">Recruiting emails</p>
                  <h3 id="registered-email-title" className="mt-1 text-lg font-semibold text-ax-navy">
                    Registered emails
                  </h3>
                </div>
                <Button variant="secondary" onClick={() => setOpen(false)}>
                  Close
                </Button>
              </div>
              <div className="border-b border-ax-line px-5 py-3">
                <label htmlFor="registered-email-search" className="text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
                  Search emails
                </label>
                <input
                  id="registered-email-search"
                  type="search"
                  value={query}
                  placeholder="Search by email"
                  className="mt-1.5 w-full rounded-xl bg-white px-3 py-2 text-sm text-ax-ink shadow-[0_4px_14px_rgba(8,22,43,0.04)] ring-[0.5px] ring-ax-line outline-none placeholder:text-[#8aa0b2] focus:ring-2 focus:ring-ax-blue"
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <div className="overflow-auto px-5 py-4">
                {state.prospects.length === 0 && (
                  <p className="rounded-md border border-dashed border-ax-line px-3 py-8 text-center text-sm text-ax-muted">
                    No emails have been added in Recruiting emails.
                  </p>
                )}
                {state.prospects.length > 0 && rows.length === 0 && (
                  <p className="rounded-md border border-dashed border-ax-line px-3 py-8 text-center text-sm text-ax-muted">
                    No emails match.
                  </p>
                )}
                {rows.length > 0 && (
                  <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-ax-line text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase">
                        <th className="px-2 py-2 font-semibold">Email</th>
                        <th className="px-2 py-2 font-semibold">Recruiting emails</th>
                        <th className="px-2 py-2 font-semibold">Application link</th>
                        <th className="px-2 py-2 font-semibold">Schedule calls</th>
                        <th className="px-2 py-2 font-semibold">Project manager call</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((person) => (
                        <tr key={person.id} className="border-b border-ax-line last:border-b-0">
                          <td className="max-w-[240px] truncate px-2 py-2 font-semibold text-ax-navy">{person.email}</td>
                          <td className="px-2 py-2">{progressLabel(person)}</td>
                          <td className="px-2 py-2">{progressLabel(personByEmail(state.applicants, person.email))}</td>
                          <td className="px-2 py-2">{progressLabel(personByEmail(state.candidates, person.email))}</td>
                          <td className="px-2 py-2">{progressLabel(personByEmail(state.hires, person.email))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

export function ClearProgressButton() {
  const state = useSyncExternalStore(subscribeSending, getSendingSnapshot, getSendingServerSnapshot);
  const [open, setOpen] = useState(false);
  const count = state.prospects.length + state.applicants.length + state.candidates.length + state.hires.length;

  function clearProgress() {
    clearBackgroundSend();
    const current = getSendingSnapshot();
    saveSending({
      ...current,
      prospects: [],
      applicants: [],
      candidates: [],
      hires: [],
      schedule: { ...current.schedule, candidateId: "" },
      pmCall: { ...current.pmCall, hireId: "" },
    });
    setOpen(false);
  }

  return (
    <>
      <button type="button" className={headerButtonClass} disabled={count === 0} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13" />
        </svg>
        <span className="hidden sm:inline">Clear progress</span>
        <span className="sr-only sm:hidden">Clear progress</span>
      </button>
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
              aria-labelledby="clear-progress-title"
              className="ax-pop w-full max-w-md rounded-2xl bg-white p-5 shadow-[0_24px_60px_rgba(8,22,43,0.28)]"
            >
              <h3 id="clear-progress-title" className="text-lg font-semibold text-ax-navy">
                Clear sending progress?
              </h3>
              <p className="mt-2 text-sm text-ax-muted">
                This removes the candidates in every step, including sent, declined, and next-step status. Gmail
                accounts, SMTP accounts, and email templates stay.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button variant="danger" onClick={clearProgress}>
                  Clear
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
