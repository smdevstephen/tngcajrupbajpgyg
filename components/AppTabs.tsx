"use client";

import { useId, useState } from "react";
import { BackgroundSendBar } from "./BackgroundSendBar";
import { DownloadDatabaseButton } from "./DownloadDatabaseButton";
import { ClearProgressButton, RegisteredEmailSearch } from "./SendingHeaderActions";
import { EmailSendingPanel } from "./tabs/EmailSendingPanel";
import { SmtpPanel } from "./tabs/SmtpPanel";
import { TemplatesPanel } from "./tabs/TemplatesPanel";
import { SendIcon, SmtpIcon, TemplateIcon } from "./TabIcons";

const TABS = [
  { id: "send", label: "Email Sending", short: "Send", Icon: SendIcon },
  { id: "smtp", label: "Courier", short: "Courier", Icon: SmtpIcon },
  { id: "templates", label: "Templates", short: "Templates", Icon: TemplateIcon },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function AppTabs() {
  const [active, setActive] = useState<TabId>("send");
  const panelId = useId();
  const frame = "w-full";

  return (
    <div className="flex min-h-[100dvh] flex-col bg-ax-canvas">
      <BackgroundSendBar />
      <header className="bg-ax-navy text-white">
        <div className={`${frame} flex items-center gap-3 px-4 py-4 sm:px-6`}>
          <span className="ax-mark shrink-0" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-[0.16em] text-[#7eb6dc] uppercase">
              Analytics workspace
            </p>
            <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
              Email Sender Bot
            </h1>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <RegisteredEmailSearch />
            <ClearProgressButton />
            <DownloadDatabaseButton />
          </div>
        </div>

        <nav
          className={`${frame} hidden gap-1 px-4 sm:flex sm:px-6`}
          role="tablist"
          aria-label="Main sections"
        >
          {TABS.map((tab) => (
            <TabButton
              key={tab.id}
              tab={tab}
              selected={active === tab.id}
              panelId={panelId}
              onSelect={() => setActive(tab.id)}
              showFullLabel
            />
          ))}
        </nav>
      </header>

      <main className={`${frame} flex flex-1 flex-col px-3 py-4 pb-24 sm:px-6 sm:py-6 sm:pb-8`}>
        <article
          key={active}
          id={panelId}
          role="tabpanel"
          aria-labelledby={`tab-${active}`}
          className="ax-rise min-w-0 flex-1 rounded-2xl border border-ax-line bg-white p-4 shadow-[0_16px_40px_rgba(8,22,43,0.08)] sm:p-6 lg:p-8"
        >
          {active === "send" && <EmailSendingPanel />}
          {active === "smtp" && <SmtpPanel />}
          {active === "templates" && <TemplatesPanel />}
        </article>
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex gap-1 border-t border-[#12304d] bg-ax-navy p-2 sm:hidden"
        role="tablist"
        aria-label="Main sections"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      >
        {TABS.map((tab) => (
          <TabButton
            key={tab.id}
            tab={tab}
            selected={active === tab.id}
            panelId={panelId}
            onSelect={() => setActive(tab.id)}
            compact
          />
        ))}
      </nav>
    </div>
  );
}

type TabDef = (typeof TABS)[number];

function TabButton({
  tab,
  selected,
  panelId,
  onSelect,
  showFullLabel,
  compact,
}: {
  tab: TabDef;
  selected: boolean;
  panelId: string;
  onSelect: () => void;
  showFullLabel?: boolean;
  compact?: boolean;
}) {
  const { Icon } = tab;
  return (
    <button
      id={`tab-${tab.id}`}
      type="button"
      role="tab"
      aria-selected={selected}
      aria-controls={panelId}
      className={`flex flex-1 flex-col items-center justify-center gap-1 px-2 py-2.5 text-center transition duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ax-blue active:scale-[0.98] sm:flex-row sm:gap-2 sm:rounded-t-xl sm:border-b-2 sm:px-4 ${
        compact
          ? selected
            ? "min-h-[52px] rounded-md bg-ax-blue text-white"
            : "min-h-[52px] rounded-md text-[#c5d4e2] hover:bg-white/10 hover:text-white"
          : selected
            ? "min-h-11 border-ax-blue bg-white text-ax-navy"
            : "min-h-11 border-transparent text-[#c5d4e2] hover:bg-white/10 hover:text-white"
      }`}
      onClick={onSelect}
    >
      <Icon className={`h-5 w-5 shrink-0 sm:h-4 sm:w-4 ${selected ? "" : "opacity-80"}`} />
      <span className="text-sm font-semibold">
        {showFullLabel ? tab.label : tab.short}
      </span>
    </button>
  );
}