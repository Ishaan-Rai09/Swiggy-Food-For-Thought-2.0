import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  ChefHat,
  QrCode,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { InstallButton } from "@/components/pwa";

const steps = [
  {
    title: "Forecast demand",
    body: "A transparent model estimates meal requests from confirmations, campus history and event profile.",
  },
  {
    title: "Guarantee a minimum",
    body: "The organiser commits to a safe base quantity and pays a small fee to reserve extra kitchen capacity.",
  },
  {
    title: "Collect real intent",
    body: "Students scan at the gate and choose lunch or skip. Counters update for the organiser and kitchen.",
  },
  {
    title: "Lock the final count",
    body: "Before the preparation deadline, the organiser confirms the exact quantity. The kitchen acknowledges.",
  },
  {
    title: "Sell unused capacity",
    body: "The restaurant releases leftover slots to nearby students at a discount instead of over-preparing.",
  },
];

const roles = [
  {
    icon: Users,
    title: "Event Organiser",
    href: "/demo/organiser/dashboard",
    body: "Forecast, book, live check-in, final lock and savings analytics for every campus event.",
    points: ["AI demand forecast", "Live QR gate desk", "Final quantity lock"],
  },
  {
    icon: QrCode,
    title: "Student",
    href: "/demo/student/home",
    body: "Check in from the phone, choose lunch, carry a pickup token and buy discounted surplus meals.",
    points: ["One-tap check-in", "Meal token", "Surplus marketplace"],
  },
  {
    icon: ChefHat,
    title: "Restaurant Partner",
    href: "/demo/restaurant/dashboard",
    body: "Receive exact counts, plan prep, release spare capacity and redeem tokens without duplicate claims.",
    points: ["Final quantity ack", "Capacity release", "Kitchen queue"],
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-ivory">
      <header className="sticky top-0 z-40 border-b border-line bg-ivory/95">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center gap-4 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-[8px] bg-orange font-display text-[14px] font-bold text-white">
              F
            </span>
            <span className="font-display text-[15px] font-semibold tracking-tight">FlexiFest</span>
            <span className="hidden text-[10px] uppercase tracking-[0.14em] text-muted sm:block">by Swiggy</span>
          </Link>
          <nav className="ml-auto hidden items-center gap-5 text-[12.5px] text-ink-600 md:flex">
            <a href="#problem" className="hover:text-ink">Problem</a>
            <a href="#how" className="hover:text-ink">How it works</a>
            <a href="#roles" className="hover:text-ink">Roles</a>
            <a href="#economics" className="hover:text-ink">Economics</a>
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-4">
            <InstallButton compact />
            <Link href="/demo/organiser/dashboard">
              <Button size="sm" icon={<ArrowRight className="size-3.5" />}>Open demo</Button>
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* hero */}
        <section className="border-b border-line">
          <div className="mx-auto grid max-w-[1180px] gap-10 px-5 py-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-16">
            <div>
              <div className="flex items-center gap-2">
                <Badge tone="orange" dot>Campus food operations</Badge>
                <span className="text-[11px] text-muted">Interactive prototype</span>
              </div>
              <h1 className="mt-5 font-display text-[34px] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[46px]">
                Order the right number of meals.
                <br />
                <span className="text-orange">Not the hopeful number.</span>
              </h1>
              <p className="mt-4 max-w-[520px] text-[14px] leading-relaxed text-ink-600">
                100 students register. 80 confirm. 60 ask for lunch. FlexiFest helps colleges commit to the
                right quantity at the right time — and gives restaurants a way to earn from capacity they would
                otherwise waste.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Link href="/demo/organiser/dashboard">
                  <Button size="lg" icon={<Sparkles className="size-4" />}>Enter the live demo</Button>
                </Link>
                <Link href="/demo/student/check-in">
                  <Button size="lg" variant="secondary" icon={<ScanLine className="size-4" />}>
                    Student check-in
                  </Button>
                </Link>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5" /> No paid APIs</span>
                <span className="inline-flex items-center gap-1.5"><BadgeCheck className="size-3.5" /> Shared live state</span>
                <span className="inline-flex items-center gap-1.5"><QrCode className="size-3.5" /> QR check-in</span>
              </div>
            </div>

            <HeroPanel />
          </div>
        </section>

        {/* problem */}
        <section id="problem" className="border-b border-line bg-paper">
          <div className="mx-auto max-w-[1180px] px-5 py-12">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
              <div>
                <p className="label-xs">The gap</p>
                <h2 className="mt-2 max-w-[360px] font-display text-[26px] font-semibold leading-tight">
                  The organiser pays for attendance that never arrives.
                </h2>
                <p className="mt-3 max-w-[420px] text-[13px] leading-relaxed text-muted">
                  Food is ordered against registrations, but real appetite is lower. The difference is either
                  wasted food or a last-minute scramble for meals.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { k: "100", l: "registrations", d: "committed spend calculated here" },
                  { k: "80", l: "confirmations", d: "the usual fixed order is placed" },
                  { k: "60", l: "actual lunch", d: "20 meals paid and not eaten" },
                ].map((item, i) => (
                  <div
                    key={item.l}
                    className={`rounded-[10px] border p-4 ${
                      i === 2 ? "border-orange/35 bg-orange-tint/50" : "border-line bg-sand/40"
                    }`}
                  >
                    <p className="num text-[30px] font-medium leading-none text-ink">{item.k}</p>
                    <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-600">{item.l}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted">{item.d}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* how it works */}
        <section id="how" className="border-b border-line">
          <div className="mx-auto max-w-[1180px] px-5 py-12">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="label-xs">The operating loop</p>
                <h2 className="mt-2 font-display text-[26px] font-semibold leading-tight">Five steps, one shared state.</h2>
              </div>
              <p className="max-w-[420px] text-[12.5px] leading-relaxed text-muted">
                Every step below runs in the demo across organiser, student and restaurant screens — without a page
                refresh.
              </p>
            </div>
            <div className="mt-7 grid grid-cols-1 gap-px overflow-hidden rounded-[10px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-5">
              {steps.map((step, i) => (
                <div key={step.title} className="bg-paper p-4">
                  <span className="num text-[11px] font-semibold text-orange">0{i + 1}</span>
                  <h3 className="mt-2 font-display text-[13.5px] font-semibold leading-snug">{step.title}</h3>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* roles */}
        <section id="roles" className="border-b border-line bg-paper">
          <div className="mx-auto max-w-[1180px] px-5 py-12">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="label-xs">Three roles</p>
                <h2 className="mt-2 font-display text-[26px] font-semibold leading-tight">Built for the people in the room.</h2>
              </div>
              <span className="text-[11px] text-muted">Switch roles from the header at any time</span>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
              {roles.map((role) => {
                const Icon = role.icon;
                return (
                  <Link key={role.title} href={role.href} className="group">
                    <Card className="h-full p-5 transition-colors group-hover:border-ink/30">
                      <div className="flex items-center justify-between">
                        <span className="grid size-9 place-items-center rounded-[8px] border border-line bg-sand text-ink-600">
                          <Icon className="size-4" />
                        </span>
                        <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                      </div>
                      <h3 className="mt-4 font-display text-[15px] font-semibold">{role.title}</h3>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{role.body}</p>
                      <ul className="mt-3 space-y-1.5 border-t border-line pt-3">
                        {role.points.map((p) => (
                          <li key={p} className="flex items-center gap-2 text-[11.5px] text-ink-600">
                            <span className="size-1 rounded-full bg-orange" />
                            {p}
                          </li>
                        ))}
                      </ul>
                    </Card>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* economics */}
        <section id="economics" className="border-b border-line">
          <div className="mx-auto grid max-w-[1180px] gap-8 px-5 py-12 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="label-xs">Honest economics</p>
              <h2 className="mt-2 font-display text-[26px] font-semibold leading-tight">
                Cheaper when attendance falls. Capped when it rises.
              </h2>
              <p className="mt-3 max-w-[460px] text-[13px] leading-relaxed text-muted">
                The demo scenario: 60 guaranteed meals at ₹100, 20 flexible slots, ₹200 reservation fee.
                FlexiFest is not always cheaper than a fixed order — and the product says so.
              </p>
              <Link href="/demo/organiser/analytics" className="mt-5 inline-flex">
                <Button variant="dark" icon={<BarChart3 className="size-4" />}>See the analytics</Button>
              </Link>
            </div>
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <p className="text-[12px] font-semibold">Chitkara Tech Hackathon 2026</p>
                <Badge tone="ink">Scenario</Badge>
              </div>
              <table className="w-full text-left text-[12px]">
                <thead className="bg-sand text-[10px] uppercase tracking-[0.07em] text-muted">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Meal requests</th>
                    <th className="px-4 py-2 text-right font-semibold">Fixed booking</th>
                    <th className="px-4 py-2 text-right font-semibold">FlexiFest</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[
                    [60, "₹8,000", "₹6,200"],
                    [68, "₹8,000", "₹7,000"],
                    [78, "₹8,000", "₹8,000"],
                    [80, "₹8,000", "₹8,200"],
                  ].map((row) => (
                    <tr key={row[0]} className={row[0] === 68 ? "bg-orange-tint/40" : undefined}>
                      <td className="num px-4 py-2 font-medium">{row[0]}</td>
                      <td className="num px-4 py-2 text-right text-muted">{row[1]}</td>
                      <td className="num px-4 py-2 text-right font-medium">{row[2]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-line px-4 py-2.5 text-[10.5px] leading-relaxed text-muted">
                Illustrative pricing. At full 80-meal demand the fixed order is ₹200 cheaper.
              </p>
            </Card>
          </div>
        </section>

        {/* cta */}
        <section className="bg-ink">
          <div className="mx-auto flex max-w-[1180px] flex-col items-start justify-between gap-6 px-5 py-12 sm:flex-row sm:items-center">
            <div>
              <p className="text-[10px] uppercase tracking-[0.14em] text-orange">90-second walkthrough</p>
              <h2 className="mt-2 max-w-[520px] font-display text-[24px] font-semibold leading-tight text-ivory sm:text-[28px]">
                Book flexibly. Check in live. Lock the count. Sell the surplus.
              </h2>
              <p className="mt-2 text-[12.5px] text-ivory/60">
                All data is seeded and resets from any screen. No live Swiggy integration is claimed.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/demo/organiser/dashboard">
                <Button size="lg" icon={<UtensilsCrossed className="size-4" />}>Organiser demo</Button>
              </Link>
              <Link href="/demo/restaurant/dashboard">
                <Button size="lg" variant="secondary" icon={<ChefHat className="size-4" />}>Kitchen demo</Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-ivory">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-2 px-5 py-6 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>Swiggy FlexiFest · Product prototype with simulated data, payments and QR scans.</p>
          <p className="inline-flex items-center gap-1.5">
            <ShoppingBag className="size-3.5" /> Built for campus food operations
          </p>
        </div>
      </footer>
    </div>
  );
}

function HeroPanel() {
  return (
    <div className="relative">
      <div className="absolute -inset-x-2 -top-2 bottom-6 rounded-[12px] border border-line bg-sand/50" />
      <Card className="relative overflow-hidden shadow-card">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="size-1.5 animate-pulse rounded-full bg-positive" />
            <p className="text-[11.5px] font-semibold">Chitkara Tech Hackathon 2026</p>
          </div>
          <Badge tone="orange" dot>Live</Badge>
        </div>
        <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
          {[
            { k: "60", l: "guaranteed" },
            { k: "20", l: "flexible" },
            { k: "68", l: "requests" },
          ].map((s) => (
            <div key={s.l} className="px-4 py-3">
              <p className="num text-[22px] font-medium leading-none">{s.k}</p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.08em] text-muted">{s.l}</p>
            </div>
          ))}
        </div>
        <div className="space-y-2.5 px-4 py-3.5">
          {[
            { l: "Registered", v: 100, tone: "bg-ink/25" },
            { l: "Attendance confirmed", v: 80, tone: "bg-ink/40" },
            { l: "Lunch requested", v: 68, tone: "bg-orange" },
          ].map((row) => (
            <div key={row.l}>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-muted">{row.l}</span>
                <span className="num font-medium">{row.v}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-line">
                <div className={`h-full rounded-full ${row.tone}`} style={{ width: `${row.v}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 border-t border-line bg-sand/50 px-4 py-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.08em] text-muted">Fixed booking</p>
            <p className="num mt-0.5 text-[15px] text-muted line-through">₹8,000</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.08em] text-orange-dark">FlexiFest bill</p>
            <p className="num mt-0.5 text-[15px] font-medium">₹7,000</p>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5">
          <span className="text-[10.5px] text-muted">Saved on this event</span>
          <span className="num rounded bg-positive-tint px-1.5 py-0.5 text-[11px] font-semibold text-positive">₹1,000</span>
        </div>
      </Card>
      <div className="absolute -bottom-5 -left-3 hidden w-[210px] rounded-[10px] border border-line bg-paper p-3 shadow-pop sm:block">
        <p className="text-[9.5px] uppercase tracking-[0.1em] text-muted">Kitchen capacity released</p>
        <p className="num mt-1 text-[16px] font-medium">12 slots · ₹80</p>
        <p className="mt-0.5 text-[10.5px] text-muted">Sold to campus students</p>
      </div>
    </div>
  );
}
