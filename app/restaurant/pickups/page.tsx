"use client";

import { AlertCircle, CheckCircle2, Clock, QrCode, Search, Ticket, UtensilsCrossed } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Tabs } from "@/components/ui";
import { MetricCard, PageHeader, TokenBadge } from "@/components/shared";
import { QrScanner } from "@/components/qr-scanner";
import { parseQr } from "@/lib/qr";
import { useApp } from "@/lib/store";
import { clock, timeOfDay } from "@/lib/utils";

type Feedback = { tone: "success" | "error"; title: string; detail: string };
type TabKey = "all" | "valid" | "redeemed";

export default function PickupsPage() {
  const { state, redeem, toast } = useApp();
  const restaurant = state.restaurants.find((r) => r.id === state.currentRestaurantId) ?? state.restaurants[0];
  const myEvents = state.events.filter((e) => e.restaurantId === restaurant.id);
  const myEventIds = new Set(myEvents.map((e) => e.id));

  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<TabKey>("all");

  const rows = useMemo(() => {
    return state.tickets
      .filter((t) => myEventIds.has(t.eventId))
      .map((ticket) => {
        const student = state.students.find((s) => s.id === ticket.studentId);
        const event = state.events.find((e) => e.id === ticket.eventId);
        const order = state.orders.find((o) => o.token === ticket.token);
        const offer = order ? state.offers.find((o) => o.id === order.offerId) : undefined;
        const pickup = ticket.source === "offer" && offer
          ? `${clock(offer.pickupStart)}–${clock(offer.pickupEnd)}`
          : event
            ? clock(event.collectionTime)
            : "—";
        return { ticket, student, event, order, offer, pickup };
      })
      .sort((a, b) => new Date(b.ticket.issuedAt).getTime() - new Date(a.ticket.issuedAt).getTime());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.tickets, state.students, state.orders, state.offers, state.events, state.currentRestaurantId]);

  const validCount = rows.filter((r) => r.ticket.status === "valid").length;
  const redeemedCount = rows.filter((r) => r.ticket.status === "redeemed").length;
  const eventTokens = rows.filter((r) => r.ticket.source === "event").length;
  const offerTokens = rows.filter((r) => r.ticket.source === "offer").length;

  const filtered = rows.filter((row) => {
    if (tab === "valid" && row.ticket.status !== "valid") return false;
    if (tab === "redeemed" && row.ticket.status !== "redeemed") return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      row.ticket.token.toLowerCase().includes(q) ||
      (row.student?.name.toLowerCase().includes(q) ?? false) ||
      (row.student?.rollNo.toLowerCase().includes(q) ?? false)
    );
  });

  function tryRedeem(rawToken: string) {
    const clean = rawToken.trim();
    if (!clean) return;
    const result = redeem(clean);
    const student = state.students.find((s) => s.id === (state.tickets.find((t) => t.token.toUpperCase() === clean.toUpperCase())?.studentId));
    if (result.ok) {
      setFeedback({
        tone: "success",
        title: "Meal redeemed",
        detail: `${result.message}${student ? ` Hand the meal to ${student.name}.` : ""}`,
      });
      toast("Meal redeemed", "success", result.message);
    } else {
      setFeedback({ tone: "error", title: "Redemption blocked", detail: result.message });
      toast("Redemption blocked", "error", result.message);
    }
  }

  function handleScan(raw: string) {
    const parsed = parseQr(raw);
    if (!parsed) {
      setFeedback({ tone: "error", title: "Unrecognised code", detail: "This QR code is not a FlexiFest meal token." });
      return;
    }
    if (parsed.kind === "checkin") {
      setFeedback({ tone: "error", title: "Wrong QR type", detail: "This is a student check-in pass, not a meal token. Use it at the gate desk." });
      return;
    }
    if (!parsed.token) {
      setFeedback({ tone: "error", title: "Token missing", detail: "The QR code does not contain a pickup token." });
      return;
    }
    tryRedeem(parsed.token);
  }

  const tabCount = { all: rows.length, valid: validCount, redeemed: redeemedCount };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${restaurant.name} · pickup counter`}
        title="Pickup & redemption"
        description="Scan or type student tokens to hand over meals. Every token can be redeemed only once."
        actions={<Badge tone="neutral">{myEvents.length} event{myEvents.length === 1 ? "" : "s"} at this kitchen</Badge>}
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard label="Valid tokens" value={validCount} hint="meals still to hand over" emphasis icon={<Ticket className="size-4" />} />
        <MetricCard label="Meals redeemed" value={redeemedCount} hint="collected at the counter" icon={<CheckCircle2 className="size-4" />} />
        <MetricCard label="Event meal tokens" value={eventTokens} hint="organiser-billed meals" />
        <MetricCard label="Surplus offer tokens" value={offerTokens} hint="discounted student purchases" />
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-[10px] border px-4 py-3 ${
            feedback.tone === "success" ? "border-positive/30 bg-positive-tint" : "border-danger/30 bg-danger-tint"
          }`}
          role="status"
        >
          {feedback.tone === "success" ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" />
          ) : (
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" />
          )}
          <div className="flex-1">
            <p className={`text-[12.5px] font-semibold ${feedback.tone === "success" ? "text-positive" : "text-danger"}`}>
              {feedback.title}
            </p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-600">{feedback.detail}</p>
          </div>
          <button onClick={() => setFeedback(null)} className="text-[11px] font-medium text-muted">Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card className="min-w-0">
          <CardHeader
            title="Token ledger"
            description="Event tokens and discounted offer tokens share one redemption counter."
            action={<Badge tone="neutral">{filtered.length} shown</Badge>}
          />
          <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row md:items-center md:justify-between">
            <Tabs
              tabs={[
                { value: "all", label: "All tokens", count: tabCount.all },
                { value: "valid", label: "To collect", count: tabCount.valid },
                { value: "redeemed", label: "Redeemed", count: tabCount.redeemed },
              ]}
              value={tab}
              onChange={(v) => setTab(v as TabKey)}
              className="border-none"
            />
            <div className="relative w-full md:w-[230px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search token, name or roll no."
                className="h-9 pl-8 text-[12.5px]"
                aria-label="Search tokens"
              />
            </div>
          </div>

          <div className="max-h-[540px] overflow-auto">
            <table className="w-full min-w-[700px] text-left">
              <thead className="sticky top-0 z-10 bg-sand/95">
                <tr className="border-b border-line text-[10px] uppercase tracking-[0.08em] text-muted">
                  <th className="px-4 py-2.5 font-semibold">Token</th>
                  <th className="px-4 py-2.5 font-semibold">Student</th>
                  <th className="px-4 py-2.5 font-semibold">Meal source</th>
                  <th className="px-4 py-2.5 font-semibold">Pickup</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map(({ ticket, student, event, offer, order, pickup }) => (
                  <tr key={ticket.id} className="hover:bg-sand/40">
                    <td className="num px-4 py-2.5 text-[12px] font-semibold">{ticket.token}</td>
                    <td className="px-4 py-2.5">
                      <p className="text-[12px] font-medium">{student?.name}</p>
                      <p className="num text-[10px] text-muted">{student?.rollNo}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      {ticket.source === "offer" ? (
                        <>
                          <Badge tone="ink">Surplus offer</Badge>
                          <p className="mt-0.5 text-[10px] text-muted">{offer?.title ?? "Discounted meal"}</p>
                        </>
                      ) : (
                        <>
                          <Badge tone="orange">Event meal</Badge>
                          <p className="mt-0.5 text-[10px] text-muted">{event?.mealName}</p>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="num flex items-center gap-1 text-[11px] text-ink-600">
                        <Clock className="size-3 text-muted" /> {pickup}
                      </p>
                      {order && <p className="num text-[10px] text-muted">{order.status === "redeemed" ? `collected ${timeOfDay(order.redeemedAt!)}` : "not collected"}</p>}
                    </td>
                    <td className="px-4 py-2.5">
                      <TokenBadge status={ticket.status} />
                      {ticket.redeemedAt && <p className="num mt-0.5 text-[10px] text-muted">{timeOfDay(ticket.redeemedAt)}</p>}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {ticket.status === "valid" ? (
                        <Button size="sm" variant="secondary" icon={<UtensilsCrossed className="size-3.5" />} onClick={() => tryRedeem(ticket.token)}>
                          Mark collected
                        </Button>
                      ) : (
                        <span className="text-[10.5px] text-muted">Handed over</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 && (
              <EmptyState
                icon={<Ticket className="size-4" />}
                title="No tokens match"
                description="Try another search or reset the filter tab."
                action={
                  <Button size="sm" variant="secondary" onClick={() => { setQuery(""); setTab("all"); }}>
                    Reset filters
                  </Button>
                }
              />
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              eyebrow="Redemption counter"
              title="Scan a student token"
              description="Point the camera at the QR on the student's meal ticket, or type the token."
            />
            <div className="px-4 py-4">
              <QrScanner
                onDetected={handleScan}
                manualPlaceholder="Type a token, e.g. FF-K4M2P"
                manualAction="Redeem"
                hint="Duplicate scans are blocked automatically. Try redeeming the same token twice to see the guard."
              />
              <div className="mt-3 flex flex-wrap gap-1.5">
                {rows
                  .filter((r) => r.ticket.status === "valid")
                  .slice(0, 3)
                  .map((r) => (
                    <button
                      key={r.ticket.id}
                      onClick={() => tryRedeem(r.ticket.token)}
                      className="num rounded-md border border-line bg-sand/60 px-2 py-1 text-[10.5px] font-medium text-ink-600 transition-colors hover:border-orange hover:text-orange-dark"
                      title={`Redeem for ${r.student?.name}`}
                    >
                      {r.ticket.token} · {r.student?.name.split(" ")[0]}
                    </button>
                  ))}
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
                Quick-fill tokens above use the same validation as the scanner. Meal tickets are only redeemable at the
                kitchen that owns the event.
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Counter rules" />
            <div className="space-y-2 px-4 py-3.5">
              {[
                "One token equals one meal. Redemption is final.",
                "A duplicate scan shows a blocked message with the original time.",
                "Event tokens belong to the locked count; offer tokens belong to individual students.",
                "Only valid tokens are listed for collection.",
              ].map((text) => (
                <p key={text} className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-600">
                  <QrCode className="mt-0.5 size-3.5 shrink-0 text-muted" />
                  {text}
                </p>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
