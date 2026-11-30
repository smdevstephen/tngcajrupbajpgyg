import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

const fieldClass =
  "mt-1.5 w-full min-h-10 rounded-xl border-0 bg-white px-3 py-2 text-sm text-ax-ink shadow-[0_4px_14px_rgba(8,22,43,0.04)] ring-1 ring-ax-line transition duration-200 placeholder:text-[#8aa0b2] focus-visible:-translate-y-0.5 focus-visible:shadow-[0_10px_24px_rgba(0,130,202,0.16)] focus-visible:ring-2 focus-visible:ring-ax-blue focus-visible:outline-none";

type FieldProps = {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: React.ReactNode;
};

export function Field({ label, hint, htmlFor, children }: FieldProps) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={htmlFor}
        className="block text-[11px] font-semibold tracking-[0.08em] text-ax-muted uppercase"
      >
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-sm text-ax-muted normal-case">{hint}</p>}
    </div>
  );
}

export function TextInput({
  className = "",
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input id={id} className={`${fieldClass} ${className}`} {...props} />;
}

export function TextArea({
  className = "",
  id,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      id={id}
      className={`${fieldClass} min-h-[200px] resize-y font-mono leading-relaxed ${className}`}
      {...props}
    />
  );
}