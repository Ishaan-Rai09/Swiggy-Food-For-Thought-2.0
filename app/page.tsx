import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  ChefHat,
  FlaskConical,
  QrCode,
  ShieldCheck,
  Ticket,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui";
import { InstallButton } from "@/components/pwa";

const steps = [
  {
    title: "Organiser books the event",
    body: "Pick a Swiggy partner kitchen, import its real menu, set guaranteed and flexible meals, then publish the event to campus.",
  },
  {
    title: "Students confirm and check in",
    body: "Students sign in with Google, register, check in at the gate and choose lunch or skip. No student makes a payment.",
  },
  {
    title: "Count locks, kitchen prepares",
    body: "The organiser locks the final quantity. The kitchen accepts it, cooks the exact count and redeems one-time meal tokens.",
  },
  {
    title: "Surplus goes to students",
    body: "Unused slots at a discount are released by the kitchen. Students claim a meal, and the organiser is billed for it.",
  },
];

const roles = [
  {
    icon: Users,
    title: "Event Organiser",
    body: "Creates events, tracks live check-ins, locks the count, pays the partner online or offline, and sees the bill and savings.",
  },
  {
    icon: Ticket,
    title: "Student",
    body: "Confirms attendance, checks in, picks lunch or skip, claims surplus meals and carries a one-time QR token. Nothing to pay.",
  },
  {
    icon: ChefHat,
    title: "Swiggy Partner",
    body: "Accepts final counts, updates the kitchen queue, releases unused capacity, redeems tokens and connects Swiggy for live menu import.",
  },
];

export default function RealLanding() {
  return (
    <div className="min-h-dvh bg-ivory">
      <header className="sticky top-0 z-40 border-b border-line bg-ivory/95">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center gap-4 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-[8px] bg-orange font-display text-[14px] font-bold text-white">F</span>
            <span className="font-display text-[15px] font-semibold tracking-tight">FlexiFest</span>
            <span className="hidden text-[10px] uppercase tracking-[0.14em] text-muted sm:block">by Swiggy</span>
          </Link>
          <nav className="ml-auto flex items-center gap-2 sm:gap-3">
            <Link href="/demo" className="hidden items-center gap-1.5 text-[12.5px] font-medium text-ink-600 hover:text-ink sm:inline-flex">
              <FlaskConical className="size-3.5" /> Demo
            </Link>
            <InstallButton compact />
            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-orange bg-orange px-4 text-[13px] font-medium text-white hover:bg-orange-dark"
            >
              Sign in with Google
            </Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-[1120px] px-5 pb-14 pt-14 sm:pt-20">
        <div className="max-w-[760px]">
          <Badge tone="orange" dot>Live product · MongoDB + Google sign-in</Badge>
          <h1 className="mt-5 font-display text-[34px] font-semibold leading-[1.08] tracking-tight text-ink sm:text-[50px]">
            Flexible meal booking for campus events, end to end.
          </h1>
          <p className="mt-5 max-w-[620px] text-[14px] leading-relaxed text-ink-600 sm:text-[15px]">
            Organisers book meals against real attendance. Kitchens cook the exact count. Students check in and collect. Payment stays between the organiser and the Swiggy partner kitchen.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-2.5">
            <Link
              href="/login"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-orange bg-orange px-5 text-sm font-medium text-white hover:bg-orange-dark"
            >
              Sign in with Google <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/demo"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-line-strong bg-paper px-5 text-sm font-medium text-ink hover:bg-sand"
            >
              <FlaskConical className="size-4" /> Open the guided demo
            </Link>
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5" /> Roles are stored in MongoDB and enforced on the server</span>
            <span className="inline-flex items-center gap-1.5"><QrCode className="size-3.5" /> One-time meal tokens</span>
          </p>
        </div>
      </section>

      <section className="border-y border-line bg-paper">
        <div className="mx-auto grid max-w-[1120px] grid-cols-1 gap-x-8 gap-y-6 px-5 py-12 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <div key={s.title}>
              <p className="num text-[11px] font-semibold text-orange">0{i + 1}</p>
              <h3 className="mt-2 font-display text-[15px] font-semibold text-ink">{s.title}</h3>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1120px] px-5 py-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label-xs">Three roles, one shared state</p>
            <h2 className="mt-1.5 font-display text-[24px] font-semibold tracking-tight">Each role sees only what it should.</h2>
          </div>
          <Link href="/login" className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-orange hover:text-orange-dark">
            Start as an organiser, student or partner <ArrowRight className="size-3.5" />
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {roles.map((r) => {
            const Icon = r.icon;
            return (
              <div key={r.title} className="rounded-[10px] border border-line bg-paper p-5">
                <span className="grid size-9 place-items-center rounded-[8px] border border-orange/25 bg-orange-tint text-orange-dark">
                  <Icon className="size-4" />
                </span>
                <h3 className="mt-3.5 font-display text-[15px] font-semibold">{r.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{r.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-[1120px] px-5 pb-16">
        <div className="grid grid-cols-1 gap-4 rounded-[10px] border border-line bg-ink p-6 text-ivory sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
          <div>
            <p className="label-xs text-ivory/45">Want the pitch version?</p>
            <h2 className="mt-1.5 font-display text-[22px] font-semibold">The original 90-second demo is still here.</h2>
            <p className="mt-2 max-w-[560px] text-[12.5px] leading-relaxed text-ivory/60">
              Same design and scripted scenario (100 registered, 80 confirmed, 68 meals, 12 released slots, 5 claims, 73 meals). It stays in your browser at /demo and never touches real data.
            </p>
          </div>
          <Link href="/demo" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-orange px-5 text-sm font-medium text-white hover:bg-orange-dark">
            <BarChart3 className="size-4" /> View demo <CalendarCheck className="hidden" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-line py-6 text-center text-[11px] text-muted">
        Swiggy FlexiFest · Prototype for campus event meal planning. Payments use Razorpay when keys are set; otherwise offline recording is available.
      </footer>
    </div>
  );
}
