"use client";

import Link from "next/link";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
  type Variants,
} from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarCheck,
  ChefHat,
  Plug,
  QrCode,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/* ------------------------------- primitives ------------------------------- */

function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-70px" }}
      transition={{ duration: 0.8, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

const lineVariants: Variants = {
  hidden: { y: "112%" },
  show: (i: number) => ({
    y: "0%",
    transition: { duration: 0.95, ease: EASE, delay: 0.08 + i * 0.09 },
  }),
};

function HeadlineLine({ children, i, className }: { children: ReactNode; i: number; className?: string }) {
  return (
    <span className="block overflow-hidden pb-[0.06em]">
      <motion.span variants={lineVariants} custom={i} initial="hidden" animate="show" className={cn("block", className)}>
        {children}
      </motion.span>
    </span>
  );
}

function Word({
  progress,
  range,
  children,
  accent,
}: {
  progress: MotionValue<number>;
  range: [number, number];
  children: string;
  accent?: boolean;
}) {
  const opacity = useTransform(progress, range, [0.16, 1]);
  return (
    <motion.span style={{ opacity }} className={cn("inline-block", accent && "text-orange")}>
      {children}&nbsp;
    </motion.span>
  );
}

const STATEMENT =
  "Most campus kitchens cook for a guess. FlexiFest cooks for a number — confirmed by students, checked in live, and locked by the organiser before the kitchen starts.";

function StatementWords() {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.82", "end 0.52"] });
  const words = STATEMENT.split(" ");
  return (
    <p
      ref={ref}
      className="font-grotesk text-[clamp(1.75rem,4.4vw,3.9rem)] font-medium leading-[1.1] tracking-[-0.03em] text-ink"
    >
      {words.map((word, i) => {
        const start = i / words.length;
        const end = (i + 1) / words.length;
        const bare = word.replace(/[^a-zA-Z]/g, "").toLowerCase();
        return (
          <Word key={`${word}-${i}`} progress={scrollYProgress} range={[start, end]} accent={bare === "number" || bare === "live"}>
            {word}
          </Word>
        );
      })}
    </p>
  );
}

/* ---------------------------------- data ---------------------------------- */

const STEPS = [
  {
    n: "01",
    icon: CalendarCheck,
    title: "Organiser opens the event",
    body: "Pick a Swiggy partner kitchen, import its real menu, set guaranteed and flexible meals, then publish the event to campus.",
  },
  {
    n: "02",
    icon: QrCode,
    title: "Students confirm and check in",
    body: "Google sign-in, one tap to confirm, a gate pass QR at the desk, then lunch or skip. No student makes a payment.",
  },
  {
    n: "03",
    icon: ChefHat,
    title: "Count locks, kitchen cooks",
    body: "The organiser locks the final quantity. The partner kitchen accepts it, cooks the exact count and redeems one-time meal tokens.",
  },
  {
    n: "04",
    icon: Sparkles,
    title: "Surplus finds a student",
    body: "Unused slots are released at a discount. Students claim a meal, the organiser is billed for it, nothing is wasted.",
  },
];

const ROLES: {
  n: string;
  role: string;
  icon: LucideIcon;
  body: string;
  points: string[];
}[] = [
  {
    n: "01",
    role: "Event Organiser",
    icon: Users,
    body: "Owns the event from booking to bill. Sees attendance as it happens and locks the count with confidence.",
    points: ["Create events and import menus", "Track live check-ins at the desk", "Pay online or record offline"],
  },
  {
    n: "02",
    role: "Student",
    icon: Ticket,
    body: "Confirms attendance, walks in with a QR pass and picks lunch or skip. Never opens a payment screen.",
    points: ["One tap to confirm attendance", "Gate pass and meal token in the app", "Claim discounted surplus meals"],
  },
  {
    n: "03",
    role: "Swiggy Partner",
    icon: ChefHat,
    body: "Sees the exact count before cooking. Accepts the final order, runs the kitchen queue and redeems tokens.",
    points: ["Accept locked counts and prep totals", "Release spare capacity as offers", "Connect Swiggy and import menus"],
  },
];

const TICKER = [
  "Flexible capacity",
  "Live check-ins",
  "One-time QR tokens",
  "Surplus meals",
  "Swiggy menu import",
  "Online + offline billing",
  "Zero student payments",
];

/* ---------------------------------- page ---------------------------------- */

export function Landing() {
  const lenisRef = useRef<Lenis | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
    lenisRef.current = lenis;
    let raf = 0;
    const loop = (time: number) => {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function goTo(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { offset: -64, duration: 1.15 });
    } else {
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-ivory text-ink">
      {/* ------------------------------- nav ------------------------------- */}
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 transition-all duration-300",
          scrolled ? "border-b border-line bg-ivory" : "border-b border-transparent bg-transparent",
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-4 px-5 sm:h-[68px] sm:px-8">
          <Link href="/" className="flex items-center gap-2.5" aria-label="FlexiFest home">
            <span className="grid size-8 place-items-center rounded-[10px] bg-orange font-grotesk text-[15px] font-bold text-white">F</span>
            <span className={cn("font-grotesk text-[16px] font-semibold tracking-[-0.02em] transition-colors", scrolled ? "text-ink" : "text-ivory")}>
              FlexiFest
            </span>
            <span className={cn("hidden font-mono text-[9.5px] uppercase tracking-[0.16em] transition-colors sm:block", scrolled ? "text-muted" : "text-ivory/45")}>
              by Swiggy
            </span>
          </Link>

          <nav className="mx-auto hidden items-center gap-8 md:flex">
            {[
              { id: "how", label: "How it works" },
              { id: "roles", label: "Roles" },
              { id: "product", label: "Product" },
              { id: "swiggy", label: "Swiggy link" },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => goTo(item.id)}
                className={cn(
                  "text-[13px] font-medium transition-colors",
                  scrolled ? "text-ink-600 hover:text-orange-dark" : "text-ivory/70 hover:text-ivory",
                )}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <Link
              href="/login"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-orange px-4 text-[13px] font-semibold text-white transition-colors hover:bg-orange-dark sm:px-5"
            >
              Sign in with Google <ArrowUpRight className="hidden size-4 sm:block" />
            </Link>
          </div>
        </div>
      </header>

      {/* ------------------------------- hero ------------------------------ */}
      <section className="relative overflow-hidden bg-ink text-ivory">
        <div className="pointer-events-none absolute inset-0 real-hairline-dark" aria-hidden />
        <div className="pointer-events-none absolute inset-0 real-grain" aria-hidden />
        <div
          className="pointer-events-none absolute -right-40 top-[12%] size-[620px] rounded-full bg-orange/25 blur-[150px]"
          aria-hidden
        />
        <div className="pointer-events-none absolute -right-24 top-[22%] hidden size-[520px] rounded-full border border-ivory/10 lg:block" aria-hidden>
          <div className="absolute inset-16 rounded-full border border-ivory/10" />
          <div className="absolute inset-36 rounded-full border border-orange/25" />
        </div>

        <div className="relative mx-auto flex min-h-[100svh] max-w-[1400px] flex-col px-5 pb-10 pt-28 sm:px-8 sm:pt-36">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE }}
              className="real-eyebrow flex items-center gap-2 text-ivory/60"
            >
              <span className="size-1.5 rounded-full bg-orange real-pulse-dot" />
              Campus meal operations
            </motion.p>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.3 }}
              className="hidden font-mono text-[10.5px] uppercase tracking-[0.14em] text-ivory/40 sm:block"
            >
              Live product · MongoDB · Google sign-in
            </motion.p>
          </div>

          <h1 className="real-display mt-8 text-[clamp(2.75rem,10.4vw,9.4rem)] uppercase leading-[0.88] tracking-[-0.045em] sm:mt-10">
            <HeadlineLine i={0}>Cook what</HeadlineLine>
            <HeadlineLine i={1}>
              campus <span className="font-serif-accent normal-case tracking-[-0.02em] text-orange">actually</span>
            </HeadlineLine>
            <HeadlineLine i={2}>
              eats<span className="text-orange">.</span>
            </HeadlineLine>
          </h1>

          <div className="mt-8 grid flex-1 grid-cols-1 items-end gap-8 sm:mt-10 lg:grid-cols-[1.15fr_0.85fr]">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: EASE, delay: 0.42 }}
            >
              <p className="max-w-[540px] text-[15px] leading-relaxed text-ivory/70 sm:text-[16px]">
                FlexiFest turns campus meal booking into a live number. Organisers open an event, students confirm and check in,
                the kitchen locks the exact count — and unused meals go to students at a discount.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-orange px-6 text-sm font-semibold text-white transition-all hover:bg-orange-dark active:scale-[0.97]"
                >
                  Sign in with Google <ArrowUpRight className="size-4" />
                </Link>
                <button
                  onClick={() => goTo("how")}
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-ivory/25 px-6 text-sm font-semibold text-ivory transition-colors hover:border-ivory hover:bg-ivory hover:text-ink"
                >
                  See how it works <ArrowDown className="size-4" />
                </button>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: EASE, delay: 0.55 }}
              className="hidden justify-self-end lg:block"
            >
              <div className="w-[300px] rounded-[22px] border border-ivory/12 bg-ivory/[0.04] p-5">
                <div className="flex items-center justify-between">
                  <p className="real-eyebrow text-ivory/45">Live event</p>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-orange/15 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-orange">
                    <span className="size-1.5 rounded-full bg-orange real-pulse-dot" /> Live
                  </span>
                </div>
                <p className="mt-3 font-grotesk text-[17px] font-semibold tracking-[-0.02em]">TechFest &apos;26 · Day 2</p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <p className="num text-[28px] font-medium leading-none tracking-[-0.04em]">356</p>
                    <p className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-ivory/40">Checked in</p>
                  </div>
                  <div>
                    <p className="num text-[28px] font-medium leading-none tracking-[-0.04em] text-orange">331</p>
                    <p className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-ivory/40">Lunch requests</p>
                  </div>
                </div>
                <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-ivory/10">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: "79%" }}
                    transition={{ duration: 1.4, ease: EASE, delay: 0.9 }}
                    className="h-full rounded-full bg-orange"
                  />
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-ivory/45">
                  420 registered · count locks in 02:14:09 · kitchen is Helly&apos;s Kitchen
                </p>
              </div>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: EASE, delay: 0.65 }}
            className="mt-12 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-ivory/12 pt-6 sm:mt-16 lg:grid-cols-4"
          >
            {[
              { value: "₹0", label: "Students never pay in the app" },
              { value: "3", label: "Roles, each with its own workspace" },
              { value: "1×", label: "One-time QR meal tokens" },
              { value: "MCP", label: "Live Swiggy menu import" },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="num text-[26px] font-medium leading-none tracking-[-0.04em] text-ivory sm:text-[32px]">{stat.value}</p>
                <p className="mt-2 max-w-[200px] text-[11.5px] leading-snug text-ivory/45">{stat.label}</p>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ------------------------------ ticker ----------------------------- */}
      <div className="overflow-hidden border-b border-line bg-ivory py-4">
        <div className="real-marquee-track">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex shrink-0 items-center" aria-hidden={copy === 1}>
              {TICKER.map((item) => (
                <span key={`${copy}-${item}`} className="flex items-center">
                  <span className="whitespace-nowrap px-6 font-grotesk text-[15px] font-semibold uppercase tracking-[-0.01em] text-ink sm:text-[17px]">
                    {item}
                  </span>
                  <span className="size-1.5 rounded-full bg-orange" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* ----------------------------- statement --------------------------- */}
      <section className="relative border-b border-line">
        <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-28 lg:py-36">
          <Reveal className="flex items-center justify-between gap-4">
            <p className="real-eyebrow flex items-center gap-2 text-orange-dark">
              <span className="inline-block h-px w-6 bg-orange" /> The problem
            </p>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">01 / 04</p>
          </Reveal>
          <div className="mt-8 max-w-[1180px] sm:mt-10">
            <StatementWords />
          </div>
          <div className="mt-14 grid grid-cols-1 gap-6 border-t border-line pt-8 sm:mt-20 sm:grid-cols-3">
            {[
              { k: "Before", v: "Fixed guesses. Paid for meals that never leave the kitchen." },
              { k: "With FlexiFest", v: "A live count from real check-ins. The kitchen cooks what campus asked for." },
              { k: "And after", v: "Unused capacity becomes a discounted meal for a student. Nothing is wasted." },
            ].map((item, i) => (
              <Reveal key={item.k} delay={i * 0.08}>
                <p className="real-eyebrow text-muted">{item.k}</p>
                <p className="mt-2 max-w-[320px] text-[13.5px] leading-relaxed text-ink-600">{item.v}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------ how -------------------------------- */}
      <section id="how" className="relative scroll-mt-16 overflow-hidden bg-ink text-ivory">
        <span className="pointer-events-none absolute -left-40 top-0 size-[520px] rounded-full bg-orange/15 blur-[150px]" aria-hidden />
        <div className="relative mx-auto grid max-w-[1400px] grid-cols-1 gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:py-36">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <Reveal>
              <p className="real-eyebrow flex items-center gap-2 text-orange">
                <span className="inline-block h-px w-6 bg-orange" /> How it works
              </p>
              <h2 className="real-display mt-5 text-[clamp(2.4rem,5.4vw,4.9rem)] uppercase leading-[0.9] tracking-[-0.04em]">
                Four steps.
                <br />
                One <span className="font-serif-accent normal-case tracking-[-0.02em] text-orange">live</span>
                <br />
                number.
              </h2>
              <p className="mt-6 max-w-[380px] text-[14px] leading-relaxed text-ivory/60">
                Every step is stored in MongoDB and checked on the server. Nothing depends on a spreadsheet, a group chat or a
                guess at the gate.
              </p>
              <Link
                href="/login"
                className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-orange px-6 text-sm font-semibold text-white transition-colors hover:bg-orange-dark"
              >
                Start with Google <ArrowUpRight className="size-4" />
              </Link>
            </Reveal>
          </div>

          <div>
            {STEPS.map((step, i) => {
              const Icon = step.icon;
              return (
                <Reveal key={step.n} delay={i * 0.05}>
                  <div className="group grid grid-cols-[auto_1fr] gap-5 border-t border-ivory/12 py-8 sm:gap-8 sm:py-10 lg:py-12">
                    <span className="num pt-1 text-[13px] font-medium tracking-[-0.02em] text-orange">{step.n}</span>
                    <div>
                      <div className="flex items-start justify-between gap-4">
                        <h3 className="font-grotesk text-[24px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[32px]">
                          {step.title}
                        </h3>
                        <span className="hidden size-10 shrink-0 place-items-center rounded-full border border-ivory/15 text-ivory/60 transition-colors group-hover:border-orange group-hover:bg-orange group-hover:text-ink sm:grid">
                          <Icon className="size-4" />
                        </span>
                      </div>
                      <p className="mt-3 max-w-[520px] text-[13.5px] leading-relaxed text-ivory/55 sm:text-[14.5px]">{step.body}</p>
                    </div>
                  </div>
                </Reveal>
              );
            })}
            <div className="border-t border-ivory/12" />
          </div>
        </div>
      </section>

      {/* ------------------------------ roles ------------------------------ */}
      <section id="roles" className="scroll-mt-16">
        <div className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 sm:py-28 lg:py-36">
          <Reveal className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="real-eyebrow flex items-center gap-2 text-orange-dark">
                <span className="inline-block h-px w-6 bg-orange" /> Three roles
              </p>
              <h2 className="real-display mt-5 max-w-[760px] text-[clamp(2.2rem,5vw,4.4rem)] uppercase leading-[0.92] tracking-[-0.04em]">
                Each role sees only <span className="font-serif-accent normal-case tracking-[-0.02em] text-orange">its own</span> workspace.
              </h2>
            </div>
            <p className="max-w-[280px] text-[13px] leading-relaxed text-muted">
              Google proves who you are. Your role lives in MongoDB, and every page and API call checks it on the server.
            </p>
          </Reveal>

          <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
            {ROLES.map((r, i) => {
              const Icon = r.icon;
              return (
                <Reveal key={r.role} delay={i * 0.08} className="h-full">
                  <div className="group flex h-full flex-col rounded-[24px] border border-line bg-paper p-6 transition-colors duration-300 hover:border-ink hover:bg-ink sm:p-7">
                    <div className="flex items-center justify-between">
                      <span className="num text-[12px] text-muted transition-colors group-hover:text-orange">{r.n}</span>
                      <span className="grid size-10 place-items-center rounded-full border border-line text-ink-600 transition-colors group-hover:border-ivory/20 group-hover:bg-orange group-hover:text-ink">
                        <Icon className="size-[18px]" />
                      </span>
                    </div>
                    <h3 className="mt-8 font-grotesk text-[26px] font-semibold leading-none tracking-[-0.03em] text-ink transition-colors group-hover:text-ivory">
                      {r.role}
                    </h3>
                    <p className="mt-3 text-[13.5px] leading-relaxed text-muted transition-colors group-hover:text-ivory/60">{r.body}</p>
                    <ul className="mt-8 space-y-2.5 border-t border-line pt-5 transition-colors group-hover:border-ivory/12">
                      {r.points.map((point) => (
                        <li key={point} className="flex items-start gap-2.5 text-[12.5px] leading-snug text-ink-600 transition-colors group-hover:text-ivory/80">
                          <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-orange" />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ----------------------------- product ----------------------------- */}
      <section id="product" className="scroll-mt-16 px-4 pb-20 sm:px-8 sm:pb-28 lg:pb-36">
        <div className="relative mx-auto max-w-[1400px] overflow-hidden rounded-[28px] bg-ink px-5 py-14 text-ivory sm:rounded-[36px] sm:px-10 sm:py-16 lg:px-16 lg:py-20">
          <span className="pointer-events-none absolute -bottom-40 -right-32 size-[520px] rounded-full bg-orange/20 blur-[150px]" aria-hidden />
          <div className="pointer-events-none absolute inset-0 real-hairline-dark" aria-hidden />

          <div className="relative grid grid-cols-1 items-center gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <Reveal>
                <p className="real-eyebrow flex items-center gap-2 text-orange">
                  <span className="inline-block h-px w-6 bg-orange" /> Inside the product
                </p>
                <h2 className="real-display mt-5 text-[clamp(2.2rem,4.4vw,3.9rem)] uppercase leading-[0.92] tracking-[-0.04em]">
                  Numbers that <span className="font-serif-accent normal-case tracking-[-0.02em] text-orange">move</span> as the day does.
                </h2>
                <p className="mt-5 max-w-[400px] text-[14px] leading-relaxed text-ivory/60">
                  Check-ins update live. Lunch requests update with them. The final count, the bill and the savings all follow
                  from the same shared state.
                </p>
              </Reveal>

              <div className="mt-9 space-y-0">
                {[
                  { icon: ScanLine, title: "Live check-in desk", body: "Scan a gate pass or search by roll number. The count moves as students walk in." },
                  { icon: BarChart3, title: "Bill and savings", body: "Meals × price + reservation fee + surplus claims. Compare it with a fixed booking." },
                  { icon: Plug, title: "Swiggy menu import", body: "The kitchen connects Swiggy once. Its real menu becomes the event meal." },
                ].map((f, i) => {
                  const Icon = f.icon;
                  return (
                    <Reveal key={f.title} delay={i * 0.06}>
                      <div className="flex items-start gap-4 border-t border-ivory/12 py-5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full border border-ivory/15 text-orange">
                          <Icon className="size-4" />
                        </span>
                        <div>
                          <p className="font-grotesk text-[16px] font-semibold tracking-[-0.02em]">{f.title}</p>
                          <p className="mt-1 max-w-[400px] text-[12.5px] leading-relaxed text-ivory/50">{f.body}</p>
                        </div>
                      </div>
                    </Reveal>
                  );
                })}
              </div>
            </div>

            <Reveal delay={0.15} className="relative">
              <div className="absolute -left-4 top-6 hidden h-[86%] w-[92%] -rotate-2 rounded-[24px] border border-orange/30 bg-orange/10 sm:block" aria-hidden />
              <div className="relative rounded-[22px] border border-line bg-ivory p-5 text-ink shadow-pop sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="real-eyebrow text-muted">Organiser overview</p>
                    <p className="mt-1.5 font-grotesk text-[19px] font-semibold tracking-[-0.02em]">TechFest &apos;26 · Day 2</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-positive/20 bg-positive-tint px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-positive">
                    <span className="size-1.5 rounded-full bg-positive real-pulse-dot" /> Live
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: "Registered", value: "420", tone: "" },
                    { label: "Checked in", value: "356", tone: "" },
                    { label: "Lunch", value: "331", tone: "text-orange-dark" },
                    { label: "Locked", value: "331", tone: "text-positive" },
                  ].map((m) => (
                    <div key={m.label} className="rounded-[14px] border border-line bg-paper px-3 py-3">
                      <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">{m.label}</p>
                      <p className={cn("num mt-1.5 text-[24px] font-medium leading-none tracking-[-0.04em]", m.tone || "text-ink")}>{m.value}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-3 rounded-[14px] border border-line bg-paper p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12px] font-semibold text-ink">Lunch demand</p>
                    <p className="num text-[11px] text-muted">331 of 420 registered</p>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {[
                      { label: "Checked in", pct: 85, color: "bg-ink" },
                      { label: "Collect lunch", pct: 79, color: "bg-orange" },
                      { label: "Surplus claimed", pct: 12, color: "bg-positive" },
                    ].map((bar) => (
                      <div key={bar.label} className="flex items-center gap-3">
                        <span className="w-[94px] shrink-0 text-[10.5px] text-muted">{bar.label}</span>
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                          <motion.span
                            initial={{ width: 0 }}
                            whileInView={{ width: `${bar.pct}%` }}
                            viewport={{ once: true, margin: "-60px" }}
                            transition={{ duration: 1.1, ease: EASE }}
                            className={cn("block h-full rounded-full", bar.color)}
                          />
                        </span>
                        <span className="num w-8 shrink-0 text-right text-[10.5px] text-ink-600">{bar.pct}%</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1.15fr_0.85fr]">
                  <div className="rounded-[14px] border border-line bg-paper p-4">
                    <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">Bill at lock</p>
                    <p className="num mt-1.5 text-[26px] font-medium leading-none tracking-[-0.04em]">₹33,300</p>
                    <p className="mt-2 text-[10.5px] leading-relaxed text-muted">331 meals × ₹100 + ₹200 fee. Saves ₹8,700 vs a fixed booking.</p>
                  </div>
                  <div className="flex flex-col justify-between rounded-[14px] bg-ink p-4 text-ivory">
                    <QrCode className="size-6 text-orange" />
                    <div>
                      <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-ivory/45">Meal token</p>
                      <p className="num mt-1 text-[18px] font-medium tracking-[-0.03em]">FF-4K2M9Q</p>
                      <p className="mt-1 text-[10px] text-ivory/45">One-time · redeemed at pickup</p>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ----------------------------- swiggy ------------------------------ */}
      <section id="swiggy" className="scroll-mt-16 border-t border-line">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-12 px-5 py-20 sm:px-8 sm:py-24 lg:grid-cols-[1fr_1fr] lg:gap-20 lg:py-32">
          <Reveal>
            <p className="real-eyebrow flex items-center gap-2 text-orange-dark">
              <span className="inline-block h-px w-6 bg-orange" /> Swiggy link
            </p>
            <h2 className="real-display mt-5 text-[clamp(2.2rem,4.8vw,4.2rem)] uppercase leading-[0.92] tracking-[-0.04em]">
              Connected to <span className="font-serif-accent normal-case tracking-[-0.02em] text-orange">Swiggy</span>, not copy-pasted.
            </h2>
            <p className="mt-5 max-w-[480px] text-[14px] leading-relaxed text-ink-600">
              The partner kitchen links its Swiggy account once with OAuth. FlexiFest uses Swiggy&apos;s MCP server to fetch real
              addresses, search the kitchen and import its live menu. Organisers then build events around real dishes.
            </p>
            <div className="mt-7 flex flex-wrap gap-2">
              {["OAuth 2.1 + PKCE", "Swiggy MCP", "Real menu import", "Tokens kept on the server"].map((tag) => (
                <span key={tag} className="rounded-full border border-line bg-paper px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-600">
                  {tag}
                </span>
              ))}
            </div>
          </Reveal>

          <div>
            {[
              { n: "01", title: "Connect", body: "The kitchen owner signs in to Swiggy through a secure OAuth redirect from the dashboard." },
              { n: "02", title: "Import", body: "Search for the kitchen, pick its address and pull the real menu with prices and dishes." },
              { n: "03", title: "Publish", body: "The imported dish becomes the event meal. Students see exactly what the kitchen cooks." },
            ].map((step, i) => (
              <Reveal key={step.n} delay={i * 0.07}>
                <div className="group grid grid-cols-[auto_1fr] gap-5 border-t border-line py-7 last:border-b last:border-line sm:gap-8">
                  <span className="num pt-1 text-[12px] text-orange-dark">{step.n}</span>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-grotesk text-[22px] font-semibold tracking-[-0.03em] sm:text-[26px]">{step.title}</h3>
                      <p className="mt-2 max-w-[420px] text-[13px] leading-relaxed text-muted">{step.body}</p>
                    </div>
                    <UtensilsCrossed className="mt-1 hidden size-5 shrink-0 text-line-strong transition-colors group-hover:text-orange sm:block" />
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------- CTA ------------------------------- */}
      <section className="relative overflow-hidden bg-orange text-ink">
        <div className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:linear-gradient(to_right,#172B3A_1px,transparent_1px),linear-gradient(to_bottom,#172B3A_1px,transparent_1px)] [background-size:72px_72px]" aria-hidden />
        <div className="relative mx-auto max-w-[1400px] px-5 pb-10 pt-20 sm:px-8 sm:pt-28">
          <Reveal>
            <p className="real-eyebrow flex items-center gap-2 text-ink/70">
              <span className="inline-block h-px w-6 bg-ink/60" /> Get started
            </p>
            <h2 className="real-display mt-5 text-[clamp(2.8rem,9vw,8rem)] uppercase leading-[0.88] tracking-[-0.045em]">
              Ready for your
              <br />
              next fest<span className="font-serif-accent normal-case text-ivory">?</span>
            </h2>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link
                href="/login"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-ink px-7 text-sm font-semibold text-ivory transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                Sign in with Google <ArrowUpRight className="size-4" />
              </Link>
              <p className="max-w-[320px] text-[12.5px] leading-relaxed text-ink/70">
                First organiser and first partner kitchen can join without an invite code. Students join with any Google account.
              </p>
            </div>
          </Reveal>

          {/* single demo entry, at the end of the landing page */}
          <Reveal delay={0.1}>
            <div className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-ink/20 py-6 sm:mt-20">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="size-4 text-ink/70" />
                <p className="text-[12.5px] text-ink/75">Want the 90-second pitch instead? The guided browser demo is still here.</p>
              </div>
              <Link
                href="/demo"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/35 px-5 text-[13px] font-semibold text-ink transition-colors hover:border-ink hover:bg-ink hover:text-ivory"
              >
                Open the demo <ArrowRight className="size-4" />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------ footer ----------------------------- */}
      <footer className="bg-ink text-ivory">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-5 py-10 sm:flex-row sm:items-end sm:justify-between sm:px-8">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-[10px] bg-orange font-grotesk text-[15px] font-bold text-white">F</span>
              <span className="font-grotesk text-[17px] font-semibold tracking-[-0.02em]">FlexiFest</span>
              <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-ivory/40">by Swiggy</span>
            </div>
            <p className="mt-4 max-w-[440px] text-[11.5px] leading-relaxed text-ivory/45">
              Flexible meal booking for campus events. Built on MongoDB, Google sign-in, Razorpay and Swiggy MCP. Online and offline
              payments sit between the organiser and the partner kitchen.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-[12px] text-ivory/55">
            <Link href="/login" className="transition-colors hover:text-ivory">Sign in</Link>
            <button onClick={() => goTo("how")} className="transition-colors hover:text-ivory">How it works</button>
            <button onClick={() => goTo("roles")} className="transition-colors hover:text-ivory">Roles</button>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ivory/30">© 2026</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

