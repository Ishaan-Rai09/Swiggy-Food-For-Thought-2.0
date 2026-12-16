"use client";

import { QRCodeSVG } from "qrcode.react";
import type { ReactNode } from "react";
import { Badge } from "./ui";
import type { AckStatus, EventStatus, OfferStatus, TicketStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const map: Record<EventStatus, { label: string; tone: "orange" | "positive" | "neutral" | "ink" | "warn" | "danger" }> = {
    draft: { label: "Draft", tone: "neutral" },
    requested: { label: "Awaiting kitchen", tone: "warn" },
    confirmed: { label: "Booking confirmed", tone: "orange" },
    rejected: { label: "Booking rejected", tone: "danger" },
    cancelled: { label: "Cancelled", tone: "neutral" },
    locked: { label: "Quantity locked", tone: "positive" },
    completed: { label: "Completed", tone: "ink" },
  };
  const item = map[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={item.tone} dot>{item.label}</Badge>;
}

export function AckBadge({ ack }: { ack: AckStatus }) {
  if (ack === "accepted") return <Badge tone="positive" dot>Acknowledged</Badge>;
  if (ack === "cannot-fulfil") return <Badge tone="danger" dot>Cannot fulfil</Badge>;
  return <Badge tone="warn" dot>Awaiting kitchen</Badge>;
}

export function OfferStatusBadge({ status }: { status: OfferStatus }) {
  const map: Record<OfferStatus, { label: string; tone: "positive" | "warn" | "danger" | "neutral" | "orange" }> = {
    pending: { label: "Needs approval", tone: "warn" },
    live: { label: "Live", tone: "positive" },
    declined: { label: "Declined", tone: "neutral" },
    "sold-out": { label: "Sold out", tone: "orange" },
    expired: { label: "Expired", tone: "neutral" },
  };
  const item = map[status];
  return <Badge tone={item.tone} dot>{item.label}</Badge>;
}

export function TokenBadge({ status }: { status: TicketStatus }) {
  return status === "redeemed" ? (
    <Badge tone="neutral">Redeemed</Badge>
  ) : (
    <Badge tone="positive" dot>Valid</Badge>
  );
}

export function MetricCard({
  label,
  value,
  hint,
  icon,
  emphasis = false,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  emphasis?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[10px] border bg-paper p-4",
        emphasis ? "border-orange/35" : "border-line",
      )}
    >
      {emphasis && <span className="absolute inset-x-0 top-0 h-[2px] bg-orange" />}
      <div className="flex items-start justify-between gap-2">
        <p className="label-xs">{label}</p>
        {icon && <span className="text-muted/80">{icon}</span>}
      </div>
      <p className={cn("num mt-2 text-[26px] font-medium leading-none tracking-tight", emphasis ? "text-orange-dark" : "text-ink")}>
        {value}
      </p>
      {hint && <div className="mt-2 text-[11.5px] leading-snug text-muted">{hint}</div>}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-4 border-b border-line pb-5 sm:flex-row sm:items-end">
      <div className="min-w-0">
        {eyebrow && <p className="label-xs mb-2">{eyebrow}</p>}
        <h1 className="font-display text-[22px] font-semibold leading-tight text-ink sm:text-[26px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function QrPlate({
  value,
  size = 132,
  label,
  className,
}: {
  value: string;
  size?: number;
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex flex-col items-center gap-2", className)}>
      <div className="rounded-[10px] border border-line bg-white p-3">
        <QRCodeSVG value={value} size={size} fgColor="#172B3A" bgColor="#FFFFFF" level="M" marginSize={0} />
      </div>
      {label && <p className="num text-[10px] uppercase tracking-[0.14em] text-muted">{label}</p>}
    </div>
  );
}

export function DataRow({
  label,
  value,
  mono = true,
  className,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-2", className)}>
      <span className="text-[12px] text-muted">{label}</span>
      <span className={cn("text-right text-[12.5px] font-medium text-ink", mono && "num")}>{value}</span>
    </div>
  );
}

export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <p className="label-xs">{children}</p>
      {action}
    </div>
  );
}
