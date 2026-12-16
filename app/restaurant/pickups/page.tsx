"use client";

import { CheckCircle2, QrCode, XCircle } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, CardHeader, EmptyState, Input } from "@/components/real/ui";
import { PageHeader, TokenBadge } from "@/components/real/shared";
import { QrScanner } from "@/components/qr-scanner";
import { useReal } from "@/lib/real/store";
import { parseQr } from "@/lib/qr";
import { money, timeOfDay } from "@/lib/utils";

interface Feedback {
  tone: "success" | "error";
  title: string;
  detail?: string;
}

export default function RestaurantPickupsPage() {
  const { state, loading, act, toast } = useReal();
  const [manual, setManual] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading pickups…</div>;

  const tickets = state.tickets
    .filter((t) => t.status === "valid")
    .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());

  async function redeemToken(token: string) {
    const clean = token.trim().toUpperCase();
    if (!clean) return;
    setBusy(true);
    const res = await act<{ studentName?: string }>("redeem", { token: clean });
    setBusy(false);
    if (res.ok) {
      setFeedback({ tone: "success", title: "Meal redeemed", detail: `${res.data?.studentName ?? "Student"} · token ${clean}` });
      setManual("");
      toast("Meal redeemed", "success", `${res.data?.studentName ?? "Student"} · ${clean}`);
    } else {
      setFeedback({ tone: "error", title: "Redemption blocked", detail: res.message });
    }
  }

  function handleScan(raw: string) {
    const parsed = parseQr(raw);
    const token = parsed?.kind === "meal" && parsed.token ? parsed.token : raw.trim();
    if (!token) return;
    if (parsed && parsed.kind !== "meal") {
      setFeedback({ tone: "error", title: "Wrong code", detail: "This is a gate check-in pass, not a meal token." });
      return;
    }
    void redeemToken(token);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pickups"
        title="Redeem meal tokens"
        description="Scan the student's meal QR or type the token. Redemption is atomic: the same token can never be used twice."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader eyebrow="Scan" title="Scan a meal token" description="Camera uses the browser. Manual entry works everywhere." />
          <div className="px-5 py-4">
            <QrScanner onDetected={handleScan} manualPlaceholder="FF-XXXXX or flexifest://meal?token=..." manualAction="Redeem" hint="Every redemption is checked on the server against the kitchen and token status." />
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader eyebrow="Manual entry" title="Type a token" description="Tokens are printed on the student's ticket screen." />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void redeemToken(manual);
              }}
              className="flex flex-wrap items-end gap-2 px-5 py-4"
            >
              <div className="min-w-[180px] flex-1">
                <Input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="FF-XXXXX" aria-label="Meal token" className="font-mono uppercase" />
              </div>
              <Button type="submit" loading={busy} icon={<QrCode className="size-4" />}>
                Redeem token
              </Button>
            </form>
          </Card>

          {feedback && (
            <div role="status" className={`flex items-start gap-2.5 rounded-[20px] border px-4 py-3 ${feedback.tone === "success" ? "border-positive/30 bg-positive-tint/50" : "border-danger/30 bg-danger-tint/60"}`}>
              {feedback.tone === "success" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-danger" />}
              <div>
                <p className="text-[12.5px] font-semibold text-ink">{feedback.title}</p>
                {feedback.detail && <p className="mt-0.5 text-[11.5px] text-ink-600">{feedback.detail}</p>}
              </div>
            </div>
          )}

          <Card>
            <CardHeader title={`${tickets.length} valid token${tickets.length === 1 ? "" : "s"}`} description="Recent valid tokens for your events. Tap one to redeem it manually." />
            {tickets.length === 0 ? (
              <EmptyState icon={<QrCode className="size-4" />} title="No valid tokens" description="Meal tokens appear when students choose lunch or claim a surplus meal." />
            ) : (
              <div className="max-h-[320px] divide-y divide-line overflow-y-auto">
                {tickets.slice(0, 20).map((t) => {
                  const student = state.students.find((s) => s.id === t.studentId);
                  const event = state.events.find((e) => e.id === t.eventId);
                  const order = state.orders.find((o) => o.token === t.token);
                  return (
                    <div key={t.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-medium text-ink">{student?.name ?? "Student"} <span className="num text-muted">· {t.token}</span></p>
                        <p className="mt-0.5 truncate text-[10.5px] text-muted">
                          {event?.name ?? "Event"} · {t.source === "offer" ? "Surplus meal" : "Event meal"}
                          {order ? ` · ${money(order.amount)}` : ""} · issued {timeOfDay(t.issuedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <TokenBadge status={t.status} />
                        <Button size="sm" variant="secondary" onClick={() => void redeemToken(t.token)}>
                          Redeem
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <p className="flex items-center gap-1.5 text-[11px] text-muted">
            <Badge tone="neutral">Atomic</Badge> Duplicate scans are blocked by the database, even from two phones at the same time.
          </p>
        </div>
      </div>
    </div>
  );
}
