import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "rose" | "gradient";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  children: ReactNode;
  fullWidth?: boolean;
};

const variants: Record<Variant, string> = {
  primary:
    "bg-ax-blue text-white shadow-[0_8px_18px_rgba(0,130,202,0.28)] hover:-translate-y-0.5 hover:bg-ax-blue-dark hover:shadow-[0_12px_22px_rgba(0,130,202,0.34)] active:translate-y-0 active:scale-[0.98] active:bg-ax-navy",
  secondary:
    "bg-white text-ax-ink shadow-[0_4px_12px_rgba(8,22,43,0.05)] ring-[0.5px] ring-ax-line hover:-translate-y-0.5 hover:bg-[#f4f8fb] active:translate-y-0 active:scale-[0.98] active:bg-ax-canvas",
  ghost: "text-ax-ink hover:-translate-y-0.5 hover:bg-ax-canvas active:translate-y-0 active:scale-[0.98]",
  danger:
    "bg-white text-[#b42318] shadow-[0_4px_12px_rgba(180,35,24,0.06)] ring-[0.5px] ring-[#f3c7c3] hover:-translate-y-0.5 hover:bg-[#fff5f4] active:translate-y-0 active:scale-[0.98] disabled:opacity-40",
  rose:
    "bg-[#fff1f2] text-[#9f1239] shadow-[0_4px_12px_rgba(159,18,57,0.08)] ring-[0.5px] ring-[#fecdd3] hover:-translate-y-0.5 hover:bg-[#ffe4e6] active:translate-y-0 active:scale-[0.98]",
  gradient:
    "bg-ax-blue text-white shadow-[0_8px_18px_rgba(0,130,202,0.28)] hover:-translate-y-0.5 hover:bg-ax-blue-dark active:translate-y-0 active:scale-[0.98]",
};

export function Button({
  variant = "secondary",
  fullWidth,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ax-blue disabled:translate-y-0 disabled:cursor-not-allowed disabled:shadow-none ${variants[variant]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}