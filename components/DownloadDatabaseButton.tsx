"use client";

import { useState } from "react";

const TOKEN_KEY = "export-token";

export function DownloadDatabaseButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setError("");
    let token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) {
      token = window.prompt("Enter the export token (EXPORT_TOKEN)")?.trim() ?? "";
      if (!token) return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/export", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (response.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        setError("Wrong export token.");
        return;
      }
      if (!response.ok) {
        setError("Download failed.");
        return;
      }
      sessionStorage.setItem(TOKEN_KEY, token);
      const filename =
        /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ??
        "email-sender-bot.sqlite";
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Download failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      {error && (
        <span role="alert" className="text-xs text-[#ffb4ab]">
          {error}
        </span>
      )}
      <button
        type="button"
        onClick={download}
        disabled={busy}
        className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold text-white ring-[0.5px] ring-white/25 transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ax-blue disabled:opacity-60"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v3h16v-3" />
        </svg>
        <span className="hidden sm:inline">{busy ? "Downloading…" : "Download database"}</span>
      </button>
    </div>
  );
}
