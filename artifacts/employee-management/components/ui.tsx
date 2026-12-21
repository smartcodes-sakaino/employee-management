import type { ButtonHTMLAttributes, InputHTMLAttributes, LabelHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export function Card({
  title,
  hint,
  children,
}: {
  title?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="mb-5 rounded-[20px] border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[0_2px_10px_rgba(40,32,20,0.05)]">
      {title ? <h2 className="mb-1 flex items-center gap-2 text-[17px] font-bold text-[var(--ink)]"><span className="h-[18px] w-[5px] flex-none rounded-full bg-[var(--accent)]" aria-hidden="true" />{title}</h2> : null}
      {hint ? <p className="mb-4 text-[14px] text-[var(--ink-muted)]">{hint}</p> : null}
      {children}
    </div>
  );
}

export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="mb-3.5 grid grid-cols-2 gap-3.5">{children}</div>;
}

export function Field({
  label,
  span2,
  children,
}: {
  label: string;
  span2?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${span2 ? "col-span-2" : ""}`}>
      <label className="text-[14px] font-semibold text-[var(--ink-muted)]">{label}</label>
      {children}
    </div>
  );
}

const inputClass =
  "w-full rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface-2)] px-3 py-2.5 transition-colors hover:border-[var(--accent)] focus-visible:bg-[var(--surface)] text-[15.5px] text-[var(--ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]";

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`min-h-[70px] ${inputClass} ${props.className ?? ""}`} />;
}

export function RadioLabel(props: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      {...props}
      className={`flex items-center gap-1.5 text-[15px] font-medium text-[var(--ink)] ${props.className ?? ""}`}
    />
  );
}

export function PrimaryButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`whitespace-nowrap rounded-full bg-[var(--accent)] px-6 py-2.5 text-[15px] font-bold text-[var(--accent-ink)] shadow-[0_3px_10px_-3px_var(--accent)] transition hover:-translate-y-px hover:brightness-110 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 ${
        props.className ?? ""
      }`}
    />
  );
}

export function GhostButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`whitespace-nowrap rounded-full border border-[var(--line-strong)] bg-[var(--surface)] px-5 py-2.5 text-[15px] font-bold text-[var(--ink)] transition hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-45 ${
        props.className ?? ""
      }`}
    />
  );
}

type BannerVariant = "ok" | "warn" | "danger" | "info";

const bannerVariantClass: Record<BannerVariant, string> = {
  ok: "bg-[var(--ok-bg)] text-[var(--ok-ink)]",
  warn: "bg-[var(--warn-bg)] text-[var(--warn-ink)]",
  danger: "bg-[var(--danger-bg)] text-[var(--danger-ink)]",
  info: "bg-[var(--info-bg)] text-[var(--info-ink)]",
};

export function Banner({ variant, children }: { variant: BannerVariant; children: ReactNode }) {
  return (
    <div
      className={`mb-4 flex items-center gap-2.5 rounded-[14px] px-4 py-3 text-[14.5px] font-semibold ${bannerVariantClass[variant]}`}
    >
      <span className="h-2 w-2 flex-none rounded-full bg-current" />
      {children}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  hint,
  maxWidthClass,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  hint?: string;
  maxWidthClass?: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6"
      onClick={onClose}
    >
      <div
        className={`max-h-[88vh] w-full overflow-y-auto rounded-[22px] bg-[var(--surface)] p-7 shadow-2xl ${
          maxWidthClass ?? "max-w-[520px]"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-1 text-[18px] font-bold text-[var(--ink)]">{title}</h3>
        {hint ? <p className="mb-4 text-[14px] text-[var(--ink-muted)]">{hint}</p> : null}
        {children}
      </div>
    </div>
  );
}

export function IconCopyButton({ onClick, title }: { onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="flex flex-none items-center rounded p-0.5 text-[var(--ink-faint)] hover:bg-[var(--surface-2)] hover:text-[var(--accent)]"
    >
      <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
        <rect x="5" y="5" width="7" height="7" rx="1.3" stroke="currentColor" strokeWidth="1.2" />
        <rect x="2" y="2" width="7" height="7" rx="1.3" stroke="currentColor" strokeWidth="1.2" />
      </svg>
    </button>
  );
}

export function Chip({ variant, children }: { variant: BannerVariant | "neutral"; children: ReactNode }) {
  const cls =
    variant === "neutral"
      ? "bg-[var(--surface-2)] text-[var(--ink-muted)] border border-[var(--line)]"
      : bannerVariantClass[variant];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-bold ${cls}`}>
      <span className="h-[7px] w-[7px] flex-none rounded-full bg-current" />
      {children}
    </span>
  );
}
