"use client";

import { QRCodeSVG } from "qrcode.react";
import type { ReactNode } from "react";
import { Badge } from "./ui";
import type { AckStatus, EventStatus, OfferStatus, TicketStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const map: Record<EventStatus, { label: string; tone: "orange" | "positive" | "neutral" | "ink" | "warn" | "danger" }> = {
    draft: { label: "Draft", tone: "neutral" },
    requested: { label: "Awaiting acceptance", tone: "warn" },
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
  return <Badge tone="warn" dot>Awaiting acknowledgement</Badge>;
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

export function BookingBadge({ status }: { status?: "requested" | "accepted" | "rejected" }) {
  if (status === "accepted") return <Badge tone="positive" dot>Booking accepted</Badge>;
  if (status === "rejected") return <Badge tone="danger" dot>Booking rejected</Badge>;
  return <Badge tone="warn" dot>Awaiting acceptance</Badge>;
}

export function OrderStatusBadge({ status }: { status: string }) {
  const label: Record<string, string> = {
    pending: "Payment pending",
    paid: "Paid",
    preparing: "Preparing",
    ready: "Ready for pickup",
    collected: "Collected",
    cancelled: "Cancelled",
    refunded: "Refunded",
    valid: "Paid",
    redeemed: "Collected",
  };
  const tone = status === "collected" || status === "redeemed" || status === "paid" || status === "valid" ? "positive" : status === "cancelled" || status === "refunded" ? "danger" : status === "pending" ? "warn" : "orange";
  return <Badge tone={tone} dot>{label[status] ?? status}</Badge>;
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
        "relative flex flex-col overflow-hidden rounded-[20px] border p-4 sm:p-5",
        emphasis
          ? "border-ink bg-ink text-ivory"
          : "border-line bg-paper shadow-[0_1px_2px_rgba(23,43,58,0.04)]",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={cn("real-eyebrow", emphasis ? "text-ivory/50" : "text-muted")}>{label}</p>
        {icon && (
          <span className={cn("grid size-7 place-items-center rounded-full", emphasis ? "bg-white/10 text-orange" : "bg-sand text-ink-600")}>
            {icon}
          </span>
        )}
      </div>
      <p
        className={cn(
          "num mt-3 text-[30px] font-medium leading-none tracking-[-0.04em] sm:text-[34px]",
          emphasis ? "text-ivory" : "text-ink",
        )}
      >
        {value}
      </p>
      {hint && (
        <div className={cn("mt-3 border-t pt-2.5 text-[11.5px] leading-snug", emphasis ? "border-white/12 text-ivory/60" : "border-line text-muted")}>
          {hint}
        </div>
      )}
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
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="min-w-0">
        {eyebrow && (
          <p className="real-eyebrow mb-3 flex items-center gap-2 text-orange-dark">
            <span className="inline-block h-px w-5 bg-orange" />
            {eyebrow}
          </p>
        )}
        <h1 className="real-display text-[30px] text-ink sm:text-[38px]">{title}</h1>
        {description && <p className="mt-2.5 max-w-2xl text-[13px] leading-relaxed text-ink-600">{description}</p>}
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
      <div className="rounded-[18px] border border-line bg-white p-3 shadow-[0_10px_28px_-16px_rgba(23,43,58,0.35)]">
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
    <div className={cn("flex items-baseline justify-between gap-4 border-b border-line/70 py-2.5 last:border-b-0", className)}>
      <span className="text-[12px] text-muted">{label}</span>
      <span className={cn("text-right text-[12.5px] font-medium text-ink", mono && "num")}>{value}</span>
    </div>
  );
}

export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <p className="real-eyebrow text-muted">{children}</p>
      {action}
    </div>
  );
}
