"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import {
  useEffect,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn, initials } from "@/lib/utils";

/* ---------------------------------- button --------------------------------- */

type ButtonVariant = "primary" | "secondary" | "ghost" | "dark" | "danger" | "subtle";
type ButtonSize = "sm" | "md" | "lg";

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    "bg-orange text-white border border-orange hover:bg-orange-dark hover:border-orange-dark shadow-[0_1px_0_rgba(23,43,58,0.08)]",
  secondary:
    "bg-paper text-ink border border-line-strong hover:border-ink/40 hover:bg-sand",
  ghost: "bg-transparent text-ink-600 border border-transparent hover:bg-ink/[0.05] hover:text-ink",
  dark: "bg-ink text-ivory border border-ink hover:bg-ink-800",
  danger: "bg-danger text-white border border-danger hover:bg-danger/90",
  subtle: "bg-orange-tint text-orange-dark border border-orange/25 hover:border-orange/50",
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[12.5px] gap-1.5 rounded-[7px]",
  md: "h-10 px-4 text-[13.5px] gap-2 rounded-lg",
  lg: "h-11 px-5 text-sm gap-2 rounded-lg",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        "inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-colors duration-150",
        "disabled:cursor-not-allowed disabled:opacity-45",
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
    >
      {loading ? (
        <span className="mr-1.5 size-3.5 animate-spin rounded-full border-[1.5px] border-current border-t-transparent" />
      ) : (
        icon
      )}
      {children}
    </button>
  );
}

/* ----------------------------------- card ---------------------------------- */

export function Card({ className, children, as: As = "div" }: { className?: string; children: ReactNode; as?: "div" | "section" | "article" }) {
  return (
    <As className={cn("rounded-[10px] border border-line bg-paper", className)}>{children}</As>
  );
}

export function CardHeader({
  title,
  description,
  action,
  className,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  eyebrow?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="label-xs mb-1.5">{eyebrow}</p>}
        <h3 className="font-display text-[15px] font-semibold text-ink">{title}</h3>
        {description && <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ---------------------------------- badge ---------------------------------- */

type BadgeTone = "neutral" | "orange" | "positive" | "warn" | "danger" | "ink" | "outline";

const badgeTones: Record<BadgeTone, string> = {
  neutral: "bg-ink/[0.055] text-ink-600 border-transparent",
  orange: "bg-orange-tint text-orange-dark border-orange/20",
  positive: "bg-positive-tint text-positive border-positive/20",
  warn: "bg-warn-tint text-warn border-warn/20",
  danger: "bg-danger-tint text-danger border-danger/20",
  ink: "bg-ink text-ivory border-ink",
  outline: "bg-transparent text-muted border-line-strong",
};

export function Badge({
  children,
  tone = "neutral",
  className,
  dot = false,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-[3px] text-[10.5px] font-semibold uppercase tracking-[0.06em]",
        badgeTones[tone],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/* --------------------------------- control --------------------------------- */

const controlBase =
  "w-full rounded-lg border border-line-strong bg-paper px-3 text-[13.5px] text-ink placeholder:text-muted/70 transition-colors focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/15 disabled:bg-sand disabled:text-muted";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(controlBase, "h-10", className)} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cn(controlBase, "h-10 appearance-none bg-[length:14px] pr-8", className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236d7a82' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "right 10px center",
      }}
    >
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(controlBase, "min-h-[84px] py-2.5", className)} />;
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
  htmlFor,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="flex items-baseline justify-between gap-2 text-[12px] font-semibold text-ink-600">
        <span>{label}</span>
        {hint && <span className="text-[10.5px] font-normal text-muted">{hint}</span>}
      </label>
      {children}
      {error && <p className="text-[11px] font-medium text-danger">{error}</p>}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-[22px] w-[38px] rounded-full border transition-colors",
        checked ? "border-orange bg-orange" : "border-line-strong bg-line",
      )}
    >
      <span
        className={cn(
          "absolute top-[2px] size-4 rounded-full bg-white shadow-sm transition-all",
          checked ? "left-[18px]" : "left-[2px]",
        )}
      />
    </button>
  );
}

/* ---------------------------------- tabs ----------------------------------- */

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex gap-1 overflow-x-auto border-b border-line no-scrollbar", className)} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            "relative -mb-px shrink-0 border-b-2 px-3 py-2.5 text-[12.5px] font-semibold transition-colors",
            value === tab.value
              ? "border-orange text-ink"
              : "border-transparent text-muted hover:text-ink",
          )}
        >
          {tab.label}
          {typeof tab.count === "number" && (
            <span className="num ml-1.5 text-[10.5px] text-muted">{tab.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------- progress -------------------------------- */

export function Progress({
  value,
  tone = "orange",
  className,
  height = 6,
}: {
  value: number;
  tone?: "orange" | "ink" | "positive" | "warn";
  className?: string;
  height?: number;
}) {
  const tones = {
    orange: "bg-orange",
    ink: "bg-ink",
    positive: "bg-positive",
    warn: "bg-warn",
  } as const;
  return (
    <div className={cn("w-full overflow-hidden rounded-full bg-line", className)} style={{ height }}>
      <div
        className={cn("h-full rounded-full transition-[width] duration-500", tones[tone])}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

/* --------------------------------- dialog --------------------------------- */

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6">
          <motion.div
            className="absolute inset-0 bg-ink/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, y: 16, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "relative max-h-[92vh] w-full overflow-y-auto rounded-t-[14px] border border-line bg-paper shadow-pop sm:rounded-[12px]",
              size === "sm" && "sm:max-w-md",
              size === "md" && "sm:max-w-lg",
              size === "lg" && "sm:max-w-3xl",
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div>
                <h2 id={titleId} className="font-display text-[16px] font-semibold">
                  {title}
                </h2>
                {description && <p className="mt-1 text-[12.5px] text-muted">{description}</p>}
              </div>
              <button
                onClick={onClose}
                aria-label="Close dialog"
                className="-mr-1 rounded-md p-1.5 text-muted transition-colors hover:bg-ink/5 hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="px-5 py-4">{children}</div>
            {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-sand/60 px-5 py-3">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ---------------------------------- misc ---------------------------------- */

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-ink/[0.07] font-display text-[11px] font-semibold text-ink-600",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-6 py-12 text-center", className)}>
      {icon && <div className="mb-1 grid size-9 place-items-center rounded-full border border-line bg-sand text-muted">{icon}</div>}
      <p className="font-display text-[14px] font-semibold text-ink">{title}</p>
      {description && <p className="max-w-sm text-[12.5px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-line bg-sand px-1.5 py-0.5 font-mono text-[10px] text-muted">{children}</kbd>
  );
}
