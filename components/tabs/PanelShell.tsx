import type { ReactNode } from "react";

type PanelShellProps = {
  emoji: string;
  title: string;
  subtitle: string;
  accent: "violet" | "rose" | "amber";
  children: ReactNode;
  bare?: boolean;
};

export function PanelShell({
  title,
  subtitle,
  children,
  bare = false,
}: PanelShellProps) {
  return (
    <section className="ax-rise min-w-0 space-y-5 sm:space-y-6">
      <div className="border-b border-ax-line pb-4">
        <h2 className="text-xl font-semibold tracking-tight text-ax-navy sm:text-2xl">
          {title}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ax-muted">
          {subtitle}
        </p>
      </div>

      {bare ? (
        <div className="min-w-0">{children}</div>
      ) : (
        <div className="min-w-0">{children}</div>
      )}
    </section>
  );
}