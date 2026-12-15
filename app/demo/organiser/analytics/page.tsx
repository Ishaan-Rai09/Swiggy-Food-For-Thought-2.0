"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, Info, Percent, TrendingDown, UtensilsCrossed } from "lucide-react";
import { Badge, Card, CardHeader, Progress } from "@/components/ui";
import { MetricCard, PageHeader } from "@/components/shared";
import { ChartTip, Legend, tickStyle } from "@/components/charts";
import { computeFinance, eventStats, scenarioTable } from "@/lib/engine";
import { DEMO_EVENT_ID } from "@/lib/seed";
import { useApp } from "@/lib/store";
import { money, pct, shortDate } from "@/lib/utils";

const INK = "#172B3A";
const ORANGE = "#F36B35";
const STONE = "#c9c2b3";
const STONE_DARK = "#8d97a0";

export default function AnalyticsPage() {
  const { state } = useApp();
  const event = state.events.find((e) => e.id === DEMO_EVENT_ID) ?? state.events[0];
  const stats = eventStats(event, state.checkIns);
  const finance = computeFinance(event, stats.lunch);
  const isLocked = event.status === "locked" || event.status === "completed";

  const rows = state.events.map((e) => {
    const s = eventStats(e, state.checkIns);
    const f = computeFinance(e, s.lunch);
    return { event: e, stats: s, finance: f };
  });

  const totalSpend = rows.reduce((sum, r) => sum + r.finance.finalBill, 0);
  const totalFixed = rows.reduce((sum, r) => sum + r.finance.traditionalTotal, 0);
  const totalSavings = totalFixed - totalSpend;
  const offerOrders = state.orders;
  const offerRevenue = offerOrders.reduce((sum, o) => sum + o.amount, 0);
  const unclaimed = state.tickets.filter((t) => t.status === "valid").length;
  const redeemed = state.tickets.filter((t) => t.status === "redeemed").length;
  const predictedTotal = rows.reduce((sum, r) => sum + r.event.forecast.predicted, 0);
  const actualTotal = rows.reduce((sum, r) => sum + (r.event.finalQuantity ?? r.stats.lunch), 0);

  const funnel = [
    { name: "Registered", value: stats.registered, fill: STONE },
    { name: "Attendance confirmed", value: stats.confirmed, fill: STONE_DARK },
    { name: "Checked in", value: stats.checkedIn, fill: INK },
    { name: "Lunch requested", value: stats.lunch, fill: ORANGE },
  ];

  const scenarioData = scenarioTable(event).map((s) => ({
    demand: `${s.demand}`,
    Fixed: finance.traditionalTotal,
    FlexiFest: s.bill,
  }));

  const predictionData = rows.map((r) => ({
    name: r.event.name.split(" ").slice(0, 2).join(" "),
    Predicted: r.event.forecast.predicted,
    Actual: r.event.finalQuantity ?? r.stats.lunch,
  }));

  const savingsData = rows.map((r) => ({
    name: r.event.name.split(" ").slice(0, 2).join(" "),
    saving: r.finance.savings,
    fill: r.finance.savings >= 0 ? INK : ORANGE,
  }));

  // Cumulative lunch requests over the live event window, for trend context.
  const eventCheckIns = state.checkIns
    .filter((c) => c.eventId === event.id)
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const trendStart = Math.min(
    ...eventCheckIns.map((c) => new Date(c.at).getTime()),
    new Date(`${event.date}T11:00:00`).getTime(),
  );
  const trendData = (() => {
    const points: { time: string; requests: number }[] = [];
    let cumulative = 0;
    const step = 10 * 60 * 1000;
    const lastCheckIn = eventCheckIns.length
      ? new Date(eventCheckIns[eventCheckIns.length - 1].at).getTime()
      : trendStart;
    const maxTime = Math.max(lastCheckIn, trendStart + step);
    for (let t = trendStart; t <= maxTime && points.length < 24; t += step) {
      const label = new Date(t).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
      const count = eventCheckIns.filter(
        (c) => c.meal === "collect" && new Date(c.at).getTime() <= t && new Date(c.at).getTime() > t - step,
      ).length;
      cumulative += count;
      points.push({ time: label, requests: cumulative });
    }
    if (points.length === 0) points.push({ time: "11:00 AM", requests: stats.lunch });
    return points;
  })();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Impact analytics"
        title="Demand, spend and savings"
        description="How flexible booking performed across campus events, with the live event broken out separately."
        actions={<Badge tone="warn" dot>Seeded demo data</Badge>}
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          label="Registration → attendance"
          value={`${pct(stats.confirmed, stats.registered)}%`}
          hint={`${stats.confirmed} of ${stats.registered} registrations confirmed · ${stats.checkedIn} checked in`}
          icon={<Percent className="size-4" />}
        />
        <MetricCard
          label="Attendance → meal request"
          value={`${pct(stats.lunch, stats.checkedIn || 1)}%`}
          hint={`${stats.lunch} lunch requests from ${stats.checkedIn} check-ins`}
          icon={<UtensilsCrossed className="size-4" />}
        />
        <MetricCard
          label="Predicted vs actual"
          value={`${predictedTotal} / ${actualTotal}`}
          hint="Forecast across events vs actual or locked demand"
          icon={<CheckCircle2 className="size-4" />}
        />
        <MetricCard
          label="Savings vs fixed booking"
          value={money(totalSavings)}
          hint={`${money(totalSpend)} FlexiFest spend vs ${money(totalFixed)} fixed`}
          icon={<TrendingDown className="size-4" />}
          emphasis
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.1fr_1fr]">
        <Card>
          <CardHeader
            title="Demand funnel"
            description={`${event.name} · from registration to actual meal requests.`}
            action={<Badge tone="orange" dot>Live event</Badge>}
          />
          <div className="h-[230px] px-3 py-4 sm:px-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnel} layout="vertical" margin={{ top: 0, right: 24, bottom: 0, left: 12 }} barCategoryGap="26%">
                <CartesianGrid stroke="#e6e0d5" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" {...tickStyle} axisLine={false} tickLine={false} domain={[0, stats.registered]} />
                <YAxis type="category" dataKey="name" width={118} tick={{ ...tickStyle, fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "rgba(23,43,58,0.04)" }} content={<ChartTip suffix=" students" />} />
                <Bar dataKey="value" name="Students" radius={[0, 3, 3, 0]} maxBarSize={26}>
                  {funnel.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 divide-x divide-line border-t border-line">
            {[
              { l: "Show-up from registrations", v: `${pct(stats.confirmed, stats.registered)}%` },
              { l: "Gate check-in rate", v: `${pct(stats.checkedIn, stats.confirmed)}%` },
              { l: "Lunch uptake", v: `${pct(stats.lunch, stats.checkedIn || 1)}%` },
            ].map((item) => (
              <div key={item.l} className="px-4 py-3">
                <p className="text-[10px] leading-snug text-muted">{item.l}</p>
                <p className="num mt-1 text-[15px] font-medium">{item.v}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Predicted vs actual meal demand"
            description="Forecast demand against locked or live actual demand for each event."
            action={<Legend items={[{ label: "Predicted", color: STONE_DARK }, { label: "Actual", color: ORANGE }]} />}
          />
          <div className="h-[230px] px-3 py-4 sm:px-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={predictionData} margin={{ top: 8, right: 8, bottom: 0, left: -18 }} barCategoryGap="24%" barGap={3}>
                <CartesianGrid stroke="#e6e0d5" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" {...tickStyle} axisLine={false} tickLine={false} />
                <YAxis {...tickStyle} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "rgba(23,43,58,0.04)" }} content={<ChartTip suffix=" meals" />} />
                <Bar dataKey="Predicted" fill={STONE_DARK} radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Bar dataKey="Actual" fill={ORANGE} radius={[3, 3, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="border-t border-line px-5 py-3">
            <p className="text-[11px] leading-relaxed text-muted">
              Live event forecast <span className="num text-ink">{event.forecast.predicted}</span> meals, actual{" "}
              <span className="num text-ink">{isLocked ? event.finalQuantity : stats.lunch}</span>{" "}
              {isLocked ? "locked" : "requested so far"}.
              {event.forecast.method === "historical"
                ? " Prediction uses comparable campus events."
                : " Prediction is a baseline estimate."}
            </p>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.1fr]">
        <Card>
          <CardHeader
            title="Cumulative lunch requests"
            description="Meal requests recorded at the gate over the live event window."
          />
          <div className="h-[210px] px-3 py-4 sm:px-5">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                <defs>
                  <linearGradient id="requestsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={ORANGE} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={ORANGE} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#e6e0d5" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" {...tickStyle} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis {...tickStyle} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTip suffix=" requests" />} />
                <Area
                  type="stepAfter"
                  dataKey="requests"
                  name="Lunch requests"
                  stroke={ORANGE}
                  strokeWidth={2}
                  fill="url(#requestsFill)"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
            <span className="text-[11px] text-muted">Guaranteed meals</span>
            <div className="flex flex-1 items-center gap-2 px-3">
              <Progress value={pct(stats.lunch, event.guaranteedMeals + event.flexibleCapacity)} height={5} />
            </div>
            <span className="num text-[11px] font-medium">
              {stats.lunch} / {event.guaranteedMeals + event.flexibleCapacity}
            </span>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Booking cost comparison"
            description={`${event.name}: club bill if requests land between 55 and 80 meals.`}
            action={<Legend items={[{ label: "Fixed order", color: STONE }, { label: "FlexiFest", color: ORANGE }]} />}
          />
          <div className="h-[210px] px-3 py-4 sm:px-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scenarioData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }} barCategoryGap="24%" barGap={3}>
                <CartesianGrid stroke="#e6e0d5" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="demand" {...tickStyle} axisLine={false} tickLine={false} tickFormatter={(v) => `${v} meals`} />
                <YAxis {...tickStyle} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v / 1000}k`} />
                <Tooltip cursor={{ fill: "rgba(23,43,58,0.04)" }} content={<ChartTip prefix="₹" />} />
                <Bar dataKey="Fixed" fill={STONE} radius={[3, 3, 0, 0]} maxBarSize={22} />
                <Bar dataKey="FlexiFest" fill={ORANGE} radius={[3, 3, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-start gap-1.5 border-t border-line px-5 py-2.5 text-[10.5px] leading-relaxed text-muted">
            <Info className="mt-0.5 size-3 shrink-0" />
            Above 78 meals the fixed booking is cheaper. FlexiFest sells protection against over-ordering, not a
            guaranteed discount.
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.1fr_1fr]">
        <Card>
          <CardHeader
            title="Event-wise savings"
            description="Saving against a fixed order of guaranteed + flexible capacity."
          />
          <div className="h-[210px] px-3 py-4 sm:px-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={savingsData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }} barCategoryGap="34%">
                <CartesianGrid stroke="#e6e0d5" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" {...tickStyle} axisLine={false} tickLine={false} />
                <YAxis {...tickStyle} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v}`} />
                <Tooltip cursor={{ fill: "rgba(23,43,58,0.04)" }} content={<ChartTip prefix="₹" />} />
                <Bar dataKey="saving" name="Saving" radius={[3, 3, 0, 0]} maxBarSize={40}>
                  {savingsData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="border-t border-line px-5 py-3">
            <p className="text-[11px] leading-relaxed text-muted">
              Total saved this term: <span className="num font-medium text-ink">{money(totalSavings)}</span> across{" "}
              {state.events.length} events.
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader title="Event ledger" description="Expenditure, savings and student surplus sales." />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[11.5px]">
              <thead className="bg-sand/70 text-[10px] uppercase tracking-[0.07em] text-muted">
                <tr>
                  <th className="px-4 py-2 font-semibold">Event</th>
                  <th className="px-4 py-2 text-right font-semibold">Fixed</th>
                  <th className="px-4 py-2 text-right font-semibold">FlexiFest</th>
                  <th className="px-4 py-2 text-right font-semibold">Saving</th>
                  <th className="px-4 py-2 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ event: e, finance: f }) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-ink">{e.name}</p>
                      <p className="text-[10px] text-muted">{shortDate(e.date)} · {e.finalQuantity ?? "live"}</p>
                    </td>
                    <td className="num px-4 py-2.5 text-right text-muted">{money(f.traditionalTotal)}</td>
                    <td className="num px-4 py-2.5 text-right font-medium">{money(f.finalBill)}</td>
                    <td className={`num px-4 py-2.5 text-right font-medium ${f.savings > 0 ? "text-positive" : f.savings < 0 ? "text-danger" : "text-muted"}`}>
                      {money(f.savings)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[10px] uppercase tracking-wide text-muted">
                      {e.status === "confirmed" ? "Live" : e.status === "locked" ? "Locked" : "Completed"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-2 gap-3 border-t border-line px-4 py-3.5 sm:grid-cols-4">
            {[
              { l: "Student purchases", v: `${offerOrders.length}` },
              { l: "Discounted revenue", v: money(offerRevenue) },
              { l: "Meals redeemed", v: `${redeemed}` },
              { l: "Unclaimed tokens", v: `${unclaimed}` },
            ].map((item) => (
              <div key={item.l}>
                <p className="label-xs">{item.l}</p>
                <p className="num mt-1 text-[13px] font-medium">{item.v}</p>
              </div>
            ))}
          </div>
          <div className="border-t border-line px-4 py-2.5">
            <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
              <Info className="mt-0.5 size-3 shrink-0" />
              Discounted student purchases are paid by students directly and are not part of the organiser&apos;s bill.
              Discarded meals: <span className="font-medium text-ink">not measured</span> — shown only when a kitchen
              records waste.
            </p>
          </div>
        </Card>
      </div>

      <Card className="bg-sand/50">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div>
            <p className="text-[11.5px] font-semibold">About these numbers</p>
            <p className="mt-0.5 max-w-3xl text-[11px] leading-relaxed text-muted">
              Historical comparables, completed events and offer purchases are seeded demo data. Live figures come
              from check-ins and locks you perform in this demo. No real Swiggy order, payment or kitchen data is used.
            </p>
          </div>
          <Badge tone="neutral">All-time (demo)</Badge>
        </div>
      </Card>
    </div>
  );
}
