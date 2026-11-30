"use client";

import { useState, useSyncExternalStore } from "react";
import { PanelShell } from "./PanelShell";
import { Button } from "../ui/Button";
import { Field, TextInput } from "../ui/Field";
import {
  createGmailAccountId,
  createSmtpAccountId,
  getSendingServerSnapshot,
  getSendingSnapshot,
  saveSending,
  subscribeSending,
  type GmailAccount,
  type SendingState,
  type SmtpAccount,
} from "@/lib/sending-storage";

const TABS = [
  { id: "gmail", label: "Managing Gmail", short: "Gmail" },
  { id: "smtp", label: "Managing SMTP", short: "SMTP" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const APP_PASSWORD = /^[a-zA-Z0-9]{16}$/;

function keepSelection(accounts: { id: string }[], currentId: string, fallbackId: string): string {
  if (accounts.some((account) => account.id === currentId)) return currentId;
  if (accounts.some((account) => account.id === fallbackId)) return fallbackId;
  return accounts[0]?.id ?? "";
}

function saveAccounts(next: Pick<SendingState, "gmailAccounts" | "gmailAccountId" | "smtpAccounts" | "smtpAccountId">) {
  const current = getSendingSnapshot();
  const gmail = next.gmailAccounts.find((account) => account.id === next.gmailAccountId);
  const smtp = next.smtpAccounts.find((account) => account.id === next.smtpAccountId);
  saveSending({
    ...current,
    ...next,
    gmailAddress: gmail?.address ?? "",
    gmailAppPassword: gmail?.appPassword ?? "",
    smtpHost: smtp?.host ?? "",
    smtpPort: smtp?.port || "587",
    smtpUser: smtp?.user ?? "",
    smtpPassword: smtp?.password ?? "",
    smtpSecure: Boolean(smtp?.secure),
  });
}

function EyeIcon({ off }: { off: boolean }) {
  if (off) {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M3 3l18 18" strokeLinecap="round" />
        <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" strokeLinecap="round" />
        <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.5 0 9.5 4.5 10.5 7-.4 1-1.2 2.3-2.3 3.5M6.1 6.1C4.2 7.4 2.8 9.2 1.5 12 2.5 14.5 6.5 19 12 19c1.3 0 2.5-.2 3.6-.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function PasswordField({
  id,
  label,
  hint,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <div className="relative">
        <TextInput
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          autoComplete="off"
          placeholder={placeholder}
          className="pr-12"
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="absolute top-1.5 right-1 flex h-10 w-10 items-center justify-center rounded-lg text-ax-muted transition hover:text-ax-navy focus-visible:text-ax-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ax-blue"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => setVisible((shown) => !shown)}
        >
          <EyeIcon off={visible} />
        </button>
      </div>
    </Field>
  );
}

const verifyClass =
  "!bg-white !text-[#14532d] !shadow-none !ring-[0.5px] !ring-[#14532d] hover:!bg-[#eef6f1] disabled:opacity-40";

const BLANK_IDENTITY = { recruiterName: "", companyName: "", pmName: "" };

function storedName(value: string | undefined): string {
  return (value ?? "").trim();
}

function ProfileFields({
  id,
  recruiterName,
  companyName,
  pmName,
  onRecruiterName,
  onCompanyName,
  onPmName,
}: {
  id: string;
  recruiterName: string;
  companyName: string;
  pmName: string;
  onRecruiterName: (value: string) => void;
  onCompanyName: (value: string) => void;
  onPmName: (value: string) => void;
}) {
  return (
    <>
      <Field label="Recruiter name" htmlFor={`${id}-recruiter`}>
        <TextInput
          id={`${id}-recruiter`}
          value={recruiterName}
          onChange={(event) => onRecruiterName(event.target.value)}
        />
      </Field>
      <Field label="Company name" htmlFor={`${id}-company`}>
        <TextInput
          id={`${id}-company`}
          value={companyName}
          onChange={(event) => onCompanyName(event.target.value)}
        />
      </Field>
      <Field label="Project manager name" htmlFor={`${id}-pm`}>
        <TextInput id={`${id}-pm`} value={pmName} onChange={(event) => onPmName(event.target.value)} />
      </Field>
    </>
  );
}

function VerifiedIcon() {
  return (
    <svg viewBox="0 0 64 72" className="h-11 w-10 shrink-0" role="img" aria-label="Verified">
      <path
        d="M32 2.5 58.5 12.2c1.2.5 2 1.6 2 2.9v20.4c0 16.2-10.6 27.6-26.8 33.8L32 70.2l-1.7-.9C14.1 63.1 3.5 51.7 3.5 35.5V15.1c0-1.3.8-2.4 2-2.9L32 2.5z"
        fill="#22a34a"
      />
      <path
        d="M18.2 36.4 27.4 45.6 46.4 24.8"
        fill="none"
        stroke="#fff"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

async function requestVerify(body: Record<string, unknown>): Promise<string | null> {
  try {
    const response = await fetch("/api/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok) return payload.error || "Could not verify this account.";
    return null;
  } catch {
    return "Could not verify this account.";
  }
}

function DeleteAccount({ label, onDelete }: { label: string; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="danger" className="shrink-0" onClick={() => setOpen(true)}>
        Delete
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
            aria-labelledby="delete-account-title"
            className="ax-pop w-full max-w-md rounded-2xl bg-white p-5 shadow-[0_24px_60px_rgba(8,22,43,0.28)]"
          >
            <h3 id="delete-account-title" className="text-lg font-semibold text-ax-navy">
              {label}
            </h3>
            <p className="mt-2 text-sm text-ax-muted">This removes the account from Courier.</p>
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

export function SmtpPanel() {
  const state = useSyncExternalStore(subscribeSending, getSendingSnapshot, getSendingServerSnapshot);
  const [tab, setTab] = useState<TabId>("gmail");

  return (
    <PanelShell
      emoji=""
      title="Courier"
      accent="rose"
      subtitle="Verify checks that an account can sign in. Save stores the changes. Delete asks before it removes one."
    >
      <div className="mt-2 space-y-8">
      <div
        className="flex gap-3 overflow-x-auto rounded-2xl border border-ax-line bg-[#f7fafc] p-2"
        role="tablist"
        aria-label="Courier accounts"
      >
        {TABS.map((item) => {
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`min-h-11 shrink-0 rounded-md px-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ax-blue sm:flex-1 ${
                selected ? "bg-ax-navy text-white" : "text-ax-ink hover:bg-white"
              }`}
              onClick={() => setTab(item.id)}
            >
              <span className="sm:hidden">{item.short}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="pt-2">
      {tab === "gmail" ? (
        <GmailAccounts
          accounts={state.gmailAccounts}
          selectedId={state.gmailAccountId}
          smtpAccounts={state.smtpAccounts}
          smtpAccountId={state.smtpAccountId}
        />
      ) : (
        <SmtpAccounts
          accounts={state.smtpAccounts}
          selectedId={state.smtpAccountId}
          gmailAccounts={state.gmailAccounts}
          gmailAccountId={state.gmailAccountId}
        />
      )}
      </div>
      </div>
    </PanelShell>
  );
}

function GmailAccounts({
  accounts,
  selectedId,
  smtpAccounts,
  smtpAccountId,
}: {
  accounts: GmailAccount[];
  selectedId: string;
  smtpAccounts: SmtpAccount[];
  smtpAccountId: string;
}) {
  const [draft, setDraft] = useState<GmailAccount | null>(null);

  function persist(next: GmailAccount[], preferredId: string) {
    saveAccounts({
      gmailAccounts: next,
      gmailAccountId: keepSelection(next, selectedId, preferredId),
      smtpAccounts,
      smtpAccountId,
    });
  }

  function commitDraft(account: GmailAccount): string | null {
    const address = account.address.trim();
    const appPassword = account.appPassword.replace(/\s+/g, "");
    if (!address.includes("@")) return "Enter the Gmail address.";
    if (!APP_PASSWORD.test(appPassword)) {
      return "Paste the 16-character app password from Google Account → Security → App passwords.";
    }
    if (accounts.some((item) => item.address.toLowerCase() === address.toLowerCase())) {
      return "That Gmail address is already saved.";
    }
    const saved = {
      id: account.id,
      address,
      appPassword,
      verified: account.verified,
      recruiterName: storedName(account.recruiterName),
      companyName: storedName(account.companyName),
      pmName: storedName(account.pmName),
    };
    persist([saved, ...accounts], saved.id);
    setDraft(null);
    return null;
  }

  function commitSaved(account: GmailAccount): string | null {
    const address = account.address.trim();
    const appPassword = account.appPassword.replace(/\s+/g, "");
    const current = accounts.find((item) => item.id === account.id);
    if (!address.includes("@")) return "Enter the Gmail address.";
    if (!APP_PASSWORD.test(appPassword)) {
      return "Paste the 16-character app password from Google Account → Security → App passwords.";
    }
    if (accounts.some((item) => item.id !== account.id && item.address.toLowerCase() === address.toLowerCase())) {
      return "That Gmail address is already saved.";
    }
    const verified = account.verified;
    const next = {
      id: account.id,
      address,
      appPassword,
      verified,
      recruiterName: storedName(account.recruiterName),
      companyName: storedName(account.companyName),
      pmName: storedName(account.pmName),
    };
    if (
      current?.address === next.address &&
      current.appPassword === next.appPassword &&
      current.verified === next.verified &&
      current.recruiterName === next.recruiterName &&
      current.companyName === next.companyName &&
      current.pmName === next.pmName
    ) {
      return null;
    }
    persist(
      accounts.map((item) => (item.id === account.id ? next : item)),
      account.id,
    );
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          variant="primary"
          onClick={() => {
            if (!draft) {
              setDraft({ id: createGmailAccountId(), address: "", appPassword: "", verified: false, ...BLANK_IDENTITY });
            }
          }}
        >
          + Add Gmail
        </Button>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {draft && (
          <GmailCard account={draft} fresh onCommit={commitDraft} onDelete={() => setDraft(null)} />
        )}
        {accounts.map((account) => (
          <GmailCard
            key={account.id}
            account={account}
            onCommit={commitSaved}
            onDelete={() => persist(accounts.filter((item) => item.id !== account.id), "")}
          />
        ))}
        {accounts.length === 0 && !draft && (
          <li className="rounded-md border border-dashed border-ax-line px-3 py-8 text-center text-sm text-ax-muted sm:col-span-2">
            No Gmail accounts yet.
          </li>
        )}
      </ul>
    </div>
  );
}

function gmailKey(address: string, appPassword: string): string {
  return `${address.trim().toLowerCase()}|${appPassword.replace(/\s+/g, "")}`;
}

function smtpKey(account: Pick<SmtpAccount, "host" | "port" | "user" | "password" | "secure">): string {
  return [
    account.host.trim().toLowerCase(),
    account.port.trim() || (account.secure ? "465" : "587"),
    account.user.trim().toLowerCase(),
    account.password,
    account.secure ? "ssl" : "starttls",
  ].join("|");
}

function GmailCard({
  account,
  fresh = false,
  onCommit,
  onDelete,
}: {
  account: GmailAccount;
  fresh?: boolean;
  onCommit: (account: GmailAccount) => string | null;
  onDelete: () => void;
}) {
  const [address, setAddress] = useState(account.address);
  const [appPassword, setAppPassword] = useState(account.appPassword);
  const [recruiterName, setRecruiterName] = useState(storedName(account.recruiterName));
  const [companyName, setCompanyName] = useState(storedName(account.companyName));
  const [pmName, setPmName] = useState(storedName(account.pmName));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [checking, setChecking] = useState(false);
  const [verifiedKey, setVerifiedKey] = useState<string | null>(
    account.verified ? gmailKey(account.address, account.appPassword) : null,
  );
  const currentKey = gmailKey(address, appPassword);
  const verified = verifiedKey !== null && verifiedKey === currentKey;
  const names = {
    recruiterName: recruiterName.trim(),
    companyName: companyName.trim(),
    pmName: pmName.trim(),
  };
  const dirty =
    address.trim() !== account.address.trim() ||
    appPassword.replace(/\s+/g, "") !== account.appPassword.replace(/\s+/g, "") ||
    names.recruiterName !== storedName(account.recruiterName) ||
    names.companyName !== storedName(account.companyName) ||
    names.pmName !== storedName(account.pmName);

  function save() {
    if (!dirty) return;
    const message = onCommit({ id: account.id, address, appPassword, verified, ...names });
    setError(message);
    setSaved(message === null);
    if (message === null) {
      setAddress(address.trim());
      setAppPassword(appPassword.replace(/\s+/g, ""));
    }
  }

  async function verify() {
    const nextAddress = address.trim();
    const nextPassword = appPassword.replace(/\s+/g, "");
    if (!nextAddress.includes("@")) {
      setError("Enter the Gmail address.");
      return;
    }
    if (!APP_PASSWORD.test(nextPassword)) {
      setError("Paste the 16-character app password from Google Account → Security → App passwords.");
      return;
    }
    setChecking(true);
    setError(null);
    const failure = await requestVerify({
      delivery: "gmail",
      gmailAddress: nextAddress,
      gmailAppPassword: nextPassword,
    });
    setChecking(false);
    if (failure) {
      setError(failure);
      return;
    }
    setAddress(nextAddress);
    setAppPassword(nextPassword);
    setVerifiedKey(gmailKey(nextAddress, nextPassword));
    const message = onCommit({
      id: account.id,
      address: nextAddress,
      appPassword: nextPassword,
      verified: true,
      ...names,
    });
    setError(message);
    setSaved(message === null);
  }

  return (
    <li className="ax-rise flex min-w-0 flex-col gap-3 rounded-2xl border border-ax-line bg-white p-5 shadow-[0_10px_28px_rgba(8,22,43,0.06)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_16px_36px_rgba(8,22,43,0.1)]">
      <form
        className="flex min-w-0 flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ax-navy">{fresh ? "New Gmail" : "Gmail"}</p>
        {verified && <VerifiedIcon />}
      </div>
      <Field label="Gmail address" htmlFor={`${account.id}-address`}>
        <TextInput
          id={`${account.id}-address`}
          type="email"
          value={address}
          placeholder="name@gmail.com"
          autoComplete="off"
          autoFocus={fresh}
          onChange={(event) => {
            setAddress(event.target.value);
            setSaved(false);
          }}
        />
      </Field>
      <PasswordField
        id={`${account.id}-password`}
        label="App password"
        hint="16 characters from Google Account → Security → App passwords. Spaces are removed."
        value={appPassword}
        placeholder="abcd efgh ijkl mnop"
        onChange={(value) => {
          setAppPassword(value);
          setSaved(false);
        }}
      />
      <ProfileFields
        id={account.id}
        recruiterName={recruiterName}
        companyName={companyName}
        pmName={pmName}
        onRecruiterName={(value) => {
          setRecruiterName(value);
          setSaved(false);
        }}
        onCompanyName={(value) => {
          setCompanyName(value);
          setSaved(false);
        }}
        onPmName={(value) => {
          setPmName(value);
          setSaved(false);
        }}
      />
      {error && (
        <p className="text-sm font-medium text-[#b42318]" role="alert">
          {error}
        </p>
      )}
      {saved && !dirty && <p className="text-sm text-ax-green">Saved.</p>}
      <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
        <DeleteAccount label="Delete this Gmail account?" onDelete={onDelete} />
        <Button
          type="button"
          variant="secondary"
          disabled={verified || checking}
          className={verifyClass}
          onClick={() => void verify()}
        >
          {checking ? "Verifying…" : "Verify"}
        </Button>
        <Button variant="primary" type="submit" disabled={!dirty} className="disabled:opacity-40">
          Save
        </Button>
      </div>
      </form>
    </li>
  );
}

function SmtpAccounts({
  accounts,
  selectedId,
  gmailAccounts,
  gmailAccountId,
}: {
  accounts: SmtpAccount[];
  selectedId: string;
  gmailAccounts: GmailAccount[];
  gmailAccountId: string;
}) {
  const [draft, setDraft] = useState<SmtpAccount | null>(null);

  function persist(next: SmtpAccount[], preferredId: string) {
    saveAccounts({
      gmailAccounts,
      gmailAccountId,
      smtpAccounts: next,
      smtpAccountId: keepSelection(next, selectedId, preferredId),
    });
  }

  function normalize(account: SmtpAccount): SmtpAccount {
    return {
      id: account.id,
      host: account.host.trim(),
      port: account.port.trim() || (account.secure ? "465" : "587"),
      user: account.user.trim(),
      password: account.password,
      secure: account.secure,
      verified: account.verified,
      recruiterName: storedName(account.recruiterName),
      companyName: storedName(account.companyName),
      pmName: storedName(account.pmName),
    };
  }

  function invalid(account: SmtpAccount): string | null {
    if (!account.host || !account.user || !account.password) return "Enter the SMTP host, username, and password.";
    return null;
  }

  function commitDraft(account: SmtpAccount): string | null {
    const next = normalize(account);
    const message = invalid(next);
    if (message) return message;
    persist([next, ...accounts], next.id);
    setDraft(null);
    return null;
  }

  function commitSaved(account: SmtpAccount): string | null {
    const next = normalize(account);
    const message = invalid(next);
    if (message) return message;
    const current = accounts.find((item) => item.id === account.id);
    if (
      current &&
      current.host === next.host &&
      current.port === next.port &&
      current.user === next.user &&
      current.password === next.password &&
      current.secure === next.secure &&
      current.verified === next.verified &&
      current.recruiterName === next.recruiterName &&
      current.companyName === next.companyName &&
      current.pmName === next.pmName
    ) {
      return null;
    }
    persist(
      accounts.map((item) => (item.id === next.id ? next : item)),
      next.id,
    );
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          variant="primary"
          onClick={() => {
            if (!draft) {
              setDraft({
                id: createSmtpAccountId(),
                host: "",
                port: "587",
                user: "",
                password: "",
                secure: false,
                verified: false,
                ...BLANK_IDENTITY,
              });
            }
          }}
        >
          + Add SMTP
        </Button>
      </div>
      <ul className="grid gap-3 lg:grid-cols-2">
        {draft && (
          <SmtpCard account={draft} fresh onCommit={commitDraft} onDelete={() => setDraft(null)} />
        )}
        {accounts.map((account) => (
          <SmtpCard
            key={account.id}
            account={account}
            onCommit={commitSaved}
            onDelete={() => persist(accounts.filter((item) => item.id !== account.id), "")}
          />
        ))}
        {accounts.length === 0 && !draft && (
          <li className="rounded-md border border-dashed border-ax-line px-3 py-8 text-center text-sm text-ax-muted lg:col-span-2">
            No SMTP accounts yet.
          </li>
        )}
      </ul>
    </div>
  );
}

function SmtpCard({
  account,
  fresh = false,
  onCommit,
  onDelete,
}: {
  account: SmtpAccount;
  fresh?: boolean;
  onCommit: (account: SmtpAccount) => string | null;
  onDelete: () => void;
}) {
  const [host, setHost] = useState(account.host);
  const [port, setPort] = useState(account.port || "587");
  const [user, setUser] = useState(account.user);
  const [password, setPassword] = useState(account.password);
  const [secure, setSecure] = useState(account.secure);
  const [recruiterName, setRecruiterName] = useState(storedName(account.recruiterName));
  const [companyName, setCompanyName] = useState(storedName(account.companyName));
  const [pmName, setPmName] = useState(storedName(account.pmName));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [checking, setChecking] = useState(false);
  const [verifiedKey, setVerifiedKey] = useState<string | null>(account.verified ? smtpKey(account) : null);
  const current = { host, port, user, password, secure };
  const verified = verifiedKey !== null && verifiedKey === smtpKey(current);
  const names = {
    recruiterName: recruiterName.trim(),
    companyName: companyName.trim(),
    pmName: pmName.trim(),
  };
  const dirty =
    host.trim() !== account.host.trim() ||
    (port.trim() || "587") !== (account.port.trim() || "587") ||
    user.trim() !== account.user.trim() ||
    password !== account.password ||
    secure !== account.secure ||
    names.recruiterName !== storedName(account.recruiterName) ||
    names.companyName !== storedName(account.companyName) ||
    names.pmName !== storedName(account.pmName);

  function save() {
    if (!dirty) return;
    const message = onCommit({ id: account.id, host, port, user, password, secure, verified, ...names });
    setError(message);
    setSaved(message === null);
    if (message === null) {
      setHost(host.trim());
      setPort(port.trim() || (secure ? "465" : "587"));
      setUser(user.trim());
    }
  }

  async function verify() {
    const next = {
      host: host.trim(),
      port: port.trim() || (secure ? "465" : "587"),
      user: user.trim(),
      password,
      secure,
    };
    if (!next.host || !next.user || !next.password) {
      setError("Enter the SMTP host, username, and password.");
      return;
    }
    setChecking(true);
    setError(null);
    const failure = await requestVerify({
      delivery: "smtp",
      smtpHost: next.host,
      smtpPort: Number(next.port) || (next.secure ? 465 : 587),
      smtpUser: next.user,
      smtpPassword: next.password,
      smtpSecure: next.secure,
    });
    setChecking(false);
    if (failure) {
      setError(failure);
      return;
    }
    setHost(next.host);
    setPort(next.port);
    setUser(next.user);
    setVerifiedKey(smtpKey(next));
    const message = onCommit({ id: account.id, ...next, verified: true, ...names });
    setError(message);
    setSaved(message === null);
  }

  return (
    <li className="ax-rise flex min-w-0 flex-col gap-3 rounded-2xl border border-ax-line bg-white p-5 shadow-[0_10px_28px_rgba(8,22,43,0.06)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_16px_36px_rgba(8,22,43,0.1)]">
      <form
        className="flex min-w-0 flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-sm font-semibold text-ax-navy">{fresh ? "New SMTP" : user || "SMTP"}</p>
        {verified && <VerifiedIcon />}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
        <Field label="SMTP host" htmlFor={`${account.id}-host`}>
          <TextInput
            id={`${account.id}-host`}
            value={host}
            placeholder="smtp.example.com"
            autoFocus={fresh}
            onChange={(event) => {
              setHost(event.target.value);
              setSaved(false);
            }}
          />
        </Field>
        <Field label="Port" htmlFor={`${account.id}-port`}>
          <TextInput
            id={`${account.id}-port`}
            inputMode="numeric"
            value={port}
            onChange={(event) => {
              setPort(event.target.value);
              setSaved(false);
            }}
          />
        </Field>
      </div>
      <Field label="Security" htmlFor={`${account.id}-security`}>
        <select
          id={`${account.id}-security`}
          className="mt-1.5 w-full min-h-10 rounded-xl border-0 bg-white px-3 py-2 text-sm text-ax-ink shadow-[0_4px_14px_rgba(8,22,43,0.04)] ring-1 ring-ax-line transition duration-200 focus-visible:-translate-y-0.5 focus-visible:shadow-[0_10px_24px_rgba(0,130,202,0.16)] focus-visible:ring-2 focus-visible:ring-ax-blue focus-visible:outline-none"
          value={secure ? "ssl" : "starttls"}
          onChange={(event) => {
            const nextSecure = event.target.value === "ssl";
            setSecure(nextSecure);
            setPort(nextSecure ? "465" : "587");
            setSaved(false);
          }}
        >
          <option value="starttls">STARTTLS (587)</option>
          <option value="ssl">SSL (465)</option>
        </select>
      </Field>
      <Field label="Username" htmlFor={`${account.id}-user`}>
        <TextInput
          id={`${account.id}-user`}
          value={user}
          onChange={(event) => {
            setUser(event.target.value);
            setSaved(false);
          }}
        />
      </Field>
      <PasswordField
        id={`${account.id}-password`}
        label="Password"
        value={password}
        onChange={(value) => {
          setPassword(value);
          setSaved(false);
        }}
      />
      <ProfileFields
        id={account.id}
        recruiterName={recruiterName}
        companyName={companyName}
        pmName={pmName}
        onRecruiterName={(value) => {
          setRecruiterName(value);
          setSaved(false);
        }}
        onCompanyName={(value) => {
          setCompanyName(value);
          setSaved(false);
        }}
        onPmName={(value) => {
          setPmName(value);
          setSaved(false);
        }}
      />
      {error && (
        <p className="text-sm font-medium text-[#b42318]" role="alert">
          {error}
        </p>
      )}
      {saved && !dirty && <p className="text-sm text-ax-green">Saved.</p>}
      <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
        <DeleteAccount label="Delete this SMTP account?" onDelete={onDelete} />
        <Button
          type="button"
          variant="secondary"
          disabled={verified || checking}
          className={verifyClass}
          onClick={() => void verify()}
        >
          {checking ? "Verifying…" : "Verify"}
        </Button>
        <Button variant="primary" type="submit" disabled={!dirty} className="disabled:opacity-40">
          Save
        </Button>
      </div>
      </form>
    </li>
  );
}
