export function DownloadDatabaseButton() {
  return (
    <div className="ml-auto flex shrink-0 items-center">
      <a
        href="/api/export"
        download
        className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold text-white ring-[0.5px] ring-white/25 transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ax-blue"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v3h16v-3" />
        </svg>
        <span className="hidden sm:inline">Download database</span>
        <span className="sr-only sm:hidden">Download database</span>
      </a>
    </div>
  );
}
