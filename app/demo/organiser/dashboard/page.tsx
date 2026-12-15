"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  IndianRupee,
  Lock,
  Pin,
  QrCode,
  ScanLine,
  TrendingDown,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge, Button, Card, CardHeader, Progress } from "@/components/ui";
import { AckBadge, EventStatusBadge, MetricCard, PageHeader } from "@/components/shared";
import { ChartTip, Legend, tickStyle } from "@/components/charts";
import { computeFinance, eventStats } from "@/lib/engine";
import { DEMO_EVENT_ID } from "@/lib/seed";
import { useApp } from "@/lib/store";
import type { ActivityItem } from "@/lib/types";
import { clock, cn, money, pct, relativeTime, timeOfDay } from "@/lib/utils";

const activityIcon: Record<ActivityItem["kind"], React.ReactNode> = {
  checkin: <ScanLine className="size-3.5" />,
  meal: <UtensilsCrossed className="size-3.5" />,
  lock: <Lock className="size-3.5" />,
  ack: <CheckCircle2 className="size-3.5" />,
  offer: <TrendingDown className="size-3.5" />,
  purchase: <IndianRupee className="size-3.5" />,
  redeem: <QrCode className="size-3.5" />,
  event: <CalendarDays className="size-3.5" />,
  shortfall: <Clock className="size-3.5" />,
};

export default function OrganiserDashboard() {
  const { state, simulateCheckIns } = useApp();
  const event = state.events.find((e) => e.id === DEMO_EVENT_ID) ?? state.events[0];
  const stats = eventStats(event, state.checkIns);
  const finance = computeFinance(event, stats.lunch);
  const restaurant = state.restaurants.find((r) => r.id === event.restaurantId);
  const eventTickets = state.tickets.filter((t) => t.eventId === event.id);
  const redeemed = eventTickets.filter((t) => t.status === "redeemed").length;
  const isLocked = event.status === "locked" || event.status === "completed";

  const totalSavings = state.events.reduce((sum, e) => {
    const lunch = state.checkIns.filter((c) => c.eventId === e.id && c.meal === "collect").length;
    return sum + computeFinance(e, lunch).savings;
  }, 0);

  const demandData = [
    { name: "Registered", value: stats.registered, tone: "#c9c2b3" },
    { name: "Confirmed", value: stats.confirmed, tone: "#8d97a0" },
    { name: "Meal requests", value: stats.lunch, tone: "#F36B35" },
    { name: "Guaranteed", value: event.guaranteedMeals, tone: "#172B3A" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={state.campus}
        title="Good morning, Event Organiser"
        description="Your campus events, food commitments and savings — all in one place."
        actions={
          <>
            <Link href="/demo/organiser/events/new">
              <Button icon={<CalendarDays className="size-4" />}>Create event</Button>
            </Link>
            <Link href="/demo/organiser/check-in">
              <Button variant="secondary" icon={<ScanLine className="size-4" />}>
                Live check-in
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          label="Total events"
          value={state.events.length}
          hint="1 running today · 2 completed this term"
          icon={<CalendarDays className="size-4" />}
        />
        <MetricCard
          label="Students registered"
          value={stats.registered}
          hint={`${stats.confirmed} confirmed attendance (${pct(stats.confirmed, stats.registered)}%)`}
          icon={<Users className="size-4" />}
        />
        <MetricCard
          label="Meals confirmed"
          value={stats.lunch}
          hint={`${stats.skip} skipped · ${stats.pendingCheckIn} check-ins pending`}
          icon={<UtensilsCrossed className="size-4" />}
        />
        <MetricCard
          label="Money saved"
          value={money(totalSavings)}
          hint="Across this term vs fixed bookings"
          icon={<TrendingDown className="size-4" />}
          emphasis
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <Badge tone="orange" dot>Live today</Badge>
                  <EventStatusBadge status={event.status} />
                  <AckBadge ack={event.restaurantAck} />
                </div>
                <h2 className="font-display text-[17px] font-semibold leading-tight">{event.name}</h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
                  <span className="inline-flex items-center gap-1"><Pin className="size-3" /> {event.campus}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="size-3" /> Lunch at {clock(event.collectionTime)}</span>
                  <span className="inline-flex items-center gap-1"><CalendarDays className="size-3" /> {event.date}</span>
                </p>
              </div>
              <Link href={`/demo/organiser/events/${event.id}`}>
                <Button variant="secondary" size="sm" icon={<ArrowRight className="size-3.5" />}>
                  Open event
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-2 divide-line border-b border-line sm:grid-cols-4 sm:divide-x">
              {[
                { l: "Registered", v: stats.registered, s: "students" },
                { l: "Confirmations", v: stats.confirmed, s: `${pct(stats.confirmed, stats.registered)}% of registrations` },
                { l: "Guaranteed meals", v: event.guaranteedMeals, s: "committed base" },
                { l: "Flexible capacity", v: event.flexibleCapacity, s: "reserved slots" },
              ].map((item) => (
                <div key={item.l} className="px-5 py-3">
                  <p className="label-xs">{item.l}</p>
                  <p className="num mt-1.5 text-[22px] font-medium leading-none">{item.v}</p>
                  <p className="mt-1 text-[10.5px] text-muted">{item.s}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-0 px-5 py-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { l: "Restaurant partner", v: restaurant?.name ?? "—" },
                { l: "Meal price", v: `${money(event.mealPrice)} per meal` },
                { l: "Reservation fee", v: money(event.reservationFee) },
                { l: "Final quantity deadline", v: clock(event.lockDeadline) },
                { l: "Booking status", v: isLocked ? `Locked at ${event.finalQuantity}` : "Flexible · not locked" },
                { l: "Current bill", v: money(finance.finalBill) },
              ].map((row) => (
                <div key={row.l} className="flex items-baseline justify-between gap-3 border-b border-line/70 py-2 last:border-0 sm:last:border-b">
                  <span className="text-[11px] text-muted">{row.l}</span>
                  <span className="num text-right text-[11.5px] font-medium text-ink">{row.v}</span>
                </div>
              ))}
            </div>

            <div className="space-y-3.5 border-t border-line bg-sand/40 px-5 py-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                  <span className="text-muted">Attendance progress</span>
                  <span className="num text-ink">
                    {stats.checkedIn} / {stats.confirmed} checked in
                  </span>
                </div>
                <Progress value={pct(stats.checkedIn, stats.confirmed)} tone="ink" />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                  <span className="text-muted">Meal requests vs guaranteed</span>
                  <span className="num text-ink">
                    {stats.lunch} / {event.guaranteedMeals + event.flexibleCapacity} capacity
                  </span>
                </div>
                <Progress value={pct(stats.lunch, event.guaranteedMeals + event.flexibleCapacity)} />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                  <span className="text-muted">Food collection progress</span>
                  <span className="num text-ink">
                    {redeemed} / {eventTickets.length} meals collected
                  </span>
                </div>
                <Progress value={pct(redeemed, eventTickets.length)} tone="positive" />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
              <p className="text-[11px] text-muted">
                {stats.lunch >= event.guaranteedMeals
                  ? `${stats.lunch - event.guaranteedMeals} meals above the guarantee — within reserved capacity.`
                  : `${event.guaranteedMeals - stats.lunch} requests below the guarantee.`}
              </p>
              {isLocked ? (
                <Link href={`/demo/organiser/events/${event.id}`}>
                  <Button size="sm" variant="secondary" icon={<Lock className="size-3.5" />}>
                    View locked booking
                  </Button>
                </Link>
              ) : (
                <Link href={`/demo/organiser/events/${event.id}?lock=1`}>
                  <Button size="sm" icon={<Lock className="size-3.5" />}>
                    Lock final quantity
                  </Button>
                </Link>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Demand overview"
              description="Registrations, confirmations and actual meal requests for the live event."
              action={<Legend items={[{ label: "Live count", color: "#F36B35" }, { label: "Planning baseline", color: "#172B3A" }, { label: "Reference", color: "#c9c2b3" }]} />}
            />
            <div className="px-3 py-4 sm:px-5">
              <div className="h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={demandData} margin={{ top: 8, right: 8, bottom: 0, left: -18 }} barCategoryGap="28%">
                    <CartesianGrid stroke="#e6e0d5" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" {...tickStyle} axisLine={false} tickLine={false} />
                    <YAxis {...tickStyle} axisLine={false} tickLine={false} domain={[0, 100]} />
                    <Tooltip cursor={{ fill: "rgba(23,43,58,0.04)" }} content={<ChartTip suffix=" students" />} />
                    <Bar dataKey="value" name="Students" radius={[3, 3, 0, 0]} maxBarSize={58}>
                      {demandData.map((entry) => (
                        <Cell key={entry.name} fill={entry.tone} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <p className="text-[11px] text-muted">
                  {stats.checkedIn} of {stats.confirmed} confirmed attendees checked in.{" "}
                  {stats.lunch} requested lunch.
                </p>
                <Button size="sm" variant="ghost" onClick={simulateCheckIns} icon={<ScanLine className="size-3.5" />}>
                  Simulate gate check-ins
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className={cn(event.deadlineMissed && "border-danger/30")}>
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <p className="label-xs">Next action</p>
              <Badge tone={isLocked ? "positive" : "warn"} dot>
                {isLocked ? "Sent to kitchen" : "Deadline"}
              </Badge>
            </div>
            <div className="px-4 py-4">
              <p className="font-display text-[14px] font-semibold">
                {isLocked ? "Final order locked" : "Lock the final meal quantity"}
              </p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                {isLocked
                  ? `${event.finalQuantity} meals confirmed with ${restaurant?.name}. Kitchen status: ${event.kitchenStatus}.`
                  : `Kitchen needs the final count by ${clock(event.lockDeadline)}. Confirm ${Math.max(stats.lunch, event.guaranteedMeals)} meals now.`}
              </p>
              <div className="mt-3 space-y-1.5">
                <div className="flex items-baseline justify-between text-[11px]">
                  <span className="text-muted">Guaranteed</span>
                  <span className="num font-medium">{event.guaranteedMeals}</span>
                </div>
                <div className="flex items-baseline justify-between text-[11px]">
                  <span className="text-muted">Additional needed</span>
                  <span className="num font-medium">{Math.max(0, stats.lunch - event.guaranteedMeals)}</span>
                </div>
                <div className="flex items-baseline justify-between text-[11px]">
                  <span className="text-muted">Unused capacity</span>
                  <span className="num font-medium">{Math.max(0, event.guaranteedMeals + event.flexibleCapacity - stats.lunch)}</span>
                </div>
              </div>
              <Link href={`/demo/organiser/events/${event.id}${isLocked ? "" : "?lock=1"}`} className="mt-3 block">
                <Button size="sm" variant={isLocked ? "secondary" : "primary"} className="w-full">
                  {isLocked ? "Open final order" : "Review and lock"}
                </Button>
              </Link>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Forecast snapshot"
              eyebrow="Demand prediction"
              action={<Badge tone={event.forecast.method === "historical" ? "ink" : "warn"}>{event.forecast.method === "historical" ? "History" : "Baseline"}</Badge>}
            />
            <div className="px-4 py-4">
              <div className="flex items-end justify-between">
                <div>
                  <p className="label-xs">Predicted requests</p>
                  <p className="num mt-1 text-[30px] font-medium leading-none">{event.forecast.predicted}</p>
                </div>
                <div className="text-right">
                  <p className="label-xs">Range</p>
                  <p className="num mt-1 text-[13px] font-medium">{event.forecast.lower}–{event.forecast.upper}</p>
                </div>
              </div>
              <p className="mt-3 border-t border-line pt-3 text-[11.5px] leading-relaxed text-muted">
                {event.forecast.explanation.split(". ").slice(0, 2).join(". ")}.
              </p>
              <div className="mt-2 flex items-center gap-2">
                <Progress value={Math.round(event.forecast.confidence * 100)} tone="ink" height={4} />
                <span className="num shrink-0 text-[10.5px] text-muted">{Math.round(event.forecast.confidence * 100)}%</span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Recent activity"
              action={<Link href="/demo/organiser/analytics" className="text-[11px] font-medium text-orange hover:text-orange-dark">Analytics</Link>}
            />
            <div className="max-h-[360px] overflow-y-auto">
              {state.activity.slice(0, 9).map((item) => (
                <div key={item.id} className="flex gap-2.5 border-b border-line/70 px-4 py-2.5 last:border-0">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border border-line bg-sand text-ink-600">
                    {activityIcon[item.kind] ?? <CalendarDays className="size-3.5" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11.5px] leading-snug text-ink">{item.text}</p>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {item.meta ? `${item.meta} · ` : ""}
                      {relativeTime(item.at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-line px-4 py-2.5">
              <span className="text-[10.5px] text-muted">Last student check-in</span>
              <span className="num text-[10.5px] text-ink">
                {state.checkIns.filter((c) => c.eventId === event.id).length
                  ? timeOfDay(
                      state.checkIns
                        .filter((c) => c.eventId === event.id)
                        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())[0].at,
                    )
                  : "—"}
              </span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
