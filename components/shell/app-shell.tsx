"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChefHat,
  FlaskConical,
  Home,
  LayoutDashboard,
  MapPin,
  Menu,
  Plus,
  QrCode,
  ScanLine,
  Settings,
  ShoppingBag,
  Store,
  Ticket,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { useApp, useCurrentStudent } from "@/lib/store";
import { CAMPUSES, DEMO_EVENT_ID } from "@/lib/seed";
import type { Role } from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";
import { Avatar, Badge, Button, Dialog } from "../ui";
import { InstallButton } from "../pwa";

const ROLE_META: Record<Role, { label: string; home: string; description: string; icon: LucideIcon }> = {
  organiser: {
    label: "Event Organiser",
    home: "/demo/organiser/dashboard",
    description: "Book, track and lock food for campus events",
    icon: Users,
  },
  student: {
    label: "Student",
    home: "/demo/student/home",
    description: "Check in, get lunch, buy surplus meals",
    icon: Ticket,
  },
  restaurant: {
    label: "Restaurant Partner",
    home: "/demo/restaurant/dashboard",
    description: "Kitchen capacity, event orders, pickups",
    icon: ChefHat,
  },
};

const NAV: Record<Role, { href: string; label: string; icon: LucideIcon; exact?: boolean }[]> = {
  organiser: [
    { href: "/demo/organiser/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/demo/organiser/events", label: "My Events", icon: CalendarDays },
    { href: "/demo/organiser/events/new", label: "Create Event", icon: Plus, exact: true },
    { href: "/demo/organiser/check-in", label: "Live Check-in", icon: ScanLine },
    { href: "/demo/organiser/bookings", label: "Food Bookings", icon: UtensilsCrossed },
    { href: "/demo/organiser/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/demo/organiser/settings", label: "Settings", icon: Settings },
  ],
  restaurant: [
    { href: "/demo/restaurant/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/demo/restaurant/orders", label: "Event Bookings", icon: CalendarDays },
    { href: "/demo/restaurant/kitchen", label: "Kitchen Queue", icon: ChefHat },
    { href: "/demo/restaurant/capacity", label: "Capacity", icon: Store },
    { href: "/demo/restaurant/offers", label: "Campus Offers", icon: ShoppingBag },
    { href: "/demo/restaurant/pickups", label: "Pickups", icon: QrCode },
    { href: "/demo/restaurant/earnings", label: "Earnings", icon: Wallet },
  ],
  student: [
    { href: "/demo/student/home", label: "Home", icon: Home },
    { href: "/demo/student/check-in", label: "Check-in", icon: QrCode },
    { href: "/demo/student/offers", label: "Offers", icon: ShoppingBag },
    { href: "/demo/student/orders", label: "Orders", icon: Ticket },
  ],
};

function isActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  if (href === "/demo/organiser/events") return pathname === href || /^\/organiser\/events\/(?!new)/.test(pathname);
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ role, children }: { role: Role; children: React.ReactNode }) {
  const { state, setRole } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);

  const unread = state.notifications.filter((n) => !n.read).length;
  const nav = NAV[role];

  function switchRole(next: Role) {
    setRole(next);
    setMobileOpen(false);
    router.push(ROLE_META[next].home);
  }

  return (
    <div className="min-h-dvh bg-ivory">
      {/* ---------------------------------- sidebar --------------------------------- */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[236px] flex-col bg-ink lg:flex">
        <SidebarContent role={role} pathname={pathname} />
      </aside>

      {/* mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-ink/45" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[270px] flex-col bg-ink">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded-md p-1.5 text-ivory/60 hover:bg-white/10 hover:text-ivory"
              aria-label="Close menu"
            >
              <X className="size-4" />
            </button>
            <SidebarContent role={role} pathname={pathname} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className="lg:pl-[236px]">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-paper/95 px-3 sm:px-5">
          <button
            className="rounded-md p-2 text-ink-600 hover:bg-ink/5 lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="size-[18px]" />
          </button>

          <div className="flex items-center gap-2 lg:hidden">
            <span className="grid size-7 place-items-center rounded-[7px] bg-orange font-display text-[12px] font-bold text-white">
              F
            </span>
            <span className="font-display text-[14px] font-semibold tracking-tight">FlexiFest</span>
          </div>

          <div className="hidden items-center gap-3 lg:flex">
            <CampusSelector />
            <span className="text-[11px] text-muted">Demo mode · shared live state</span>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              onClick={() => setDemoOpen(true)}
              className="hidden items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[11.5px] font-medium text-ink-600 transition-colors hover:border-ink/30 hover:text-ink sm:inline-flex"
            >
              <FlaskConical className="size-3.5" />
              Demo tools
            </button>
            <InstallButton compact />
            <NotificationsBell unread={unread} />
            <RoleSwitcher current={role} onSwitch={switchRole} />
          </div>
        </header>

        <main className={cn("mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 sm:py-7", role === "student" && "pb-24 lg:pb-8")}>
          {children}
        </main>

        {role === "student" && (
          <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden">
            <div className="mx-auto grid max-w-lg grid-cols-4">
              {nav.map((item) => {
                const active = isActive(pathname, item.href, item.exact);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium",
                      active ? "text-orange-dark" : "text-muted",
                    )}
                  >
                    <Icon className={cn("size-[19px]", active && "text-orange")} strokeWidth={active ? 2.2 : 1.8} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </div>

      <DemoToolsDialog open={demoOpen} onClose={() => setDemoOpen(false)} role={role} />
    </div>
  );
}

function SidebarContent({
  role,
  pathname,
  onNavigate,
}: {
  role: Role;
  pathname: string;
  onNavigate?: () => void;
}) {
  const { state, resetDemo } = useApp();
  const student = useCurrentStudent();
  const restaurant = state.restaurants.find((r) => r.id === state.currentRestaurantId);

  return (
    <>
      <div className="flex items-center gap-2.5 px-5 pb-4 pt-5">
        <span className="grid size-9 place-items-center rounded-[8px] bg-orange font-display text-[15px] font-bold text-white">
          F
        </span>
        <div>
          <p className="font-display text-[15px] font-semibold leading-tight tracking-tight text-white">
            FlexiFest
          </p>
          <p className="text-[10px] uppercase tracking-[0.14em] text-ivory/45">by Swiggy</p>
        </div>
      </div>

      <div className="mx-4 mb-4 rounded-[8px] border border-white/10 bg-white/[0.04] px-3 py-2.5">
        <p className="text-[10px] uppercase tracking-[0.12em] text-ivory/45">{ROLE_META[role].label}</p>
        <p className="mt-0.5 truncate text-[12px] font-medium text-ivory/90">
          {role === "student" ? student?.name : role === "restaurant" ? restaurant?.name : "Chitkara Campus Council"}
        </p>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 no-scrollbar">
        <p className="px-3 pb-1.5 pt-1 text-[10px] uppercase tracking-[0.14em] text-ivory/35">Workspace</p>
        {NAV[role].map((item) => {
          const active = isActive(pathname, item.href, item.exact);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "group relative flex items-center gap-2.5 rounded-md px-3 py-[8.5px] text-[12.5px] font-medium transition-colors",
                active ? "bg-white/[0.09] text-white" : "text-ivory/62 hover:bg-white/[0.05] hover:text-ivory/90",
              )}
            >
              {active && <span className="absolute left-0 h-4 w-[2px] rounded-r bg-orange" />}
              <Icon className={cn("size-[15px]", active ? "text-orange" : "text-ivory/45 group-hover:text-ivory/70")} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="m-3 rounded-[8px] border border-white/10 bg-white/[0.04] p-3">
        <div className="flex items-center gap-1.5">
          <span className="size-1.5 animate-pulse rounded-full bg-orange" />
          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ivory/60">Live demo</p>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ivory/50">
          One shared state across organiser, student and kitchen screens.
        </p>
        <button
          onClick={resetDemo}
          className="mt-2 text-[11px] font-medium text-orange hover:text-orange/80"
        >
          Reset demo data
        </button>
      </div>
    </>
  );
}

function CampusSelector() {
  const { state, setCampus } = useApp();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] font-medium text-ink-600 transition-colors hover:border-ink/30"
      >
        <MapPin className="size-3.5 text-muted" />
        <span className="max-w-[190px] truncate">{state.campus}</span>
        <ChevronDown className="size-3.5 text-muted" />
      </button>
      {open && (
        <>
          <button className="fixed inset-0 z-40 cursor-default" aria-label="Close campus menu" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-10 z-50 w-[268px] rounded-[10px] border border-line bg-paper p-1.5 shadow-pop">
            <p className="px-2.5 py-1.5 text-[10px] uppercase tracking-[0.1em] text-muted">Campus</p>
            {CAMPUSES.map((campus) => (
              <button
                key={campus}
                onClick={() => {
                  setCampus(campus);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[12.5px] hover:bg-sand"
              >
                <span className={cn(campus === state.campus ? "font-medium text-ink" : "text-ink-600")}>{campus}</span>
                {campus === state.campus && <Check className="size-3.5 text-orange" />}
              </button>
            ))}
            <p className="border-t border-line px-2.5 py-2 text-[10.5px] leading-relaxed text-muted">
              Demo data belongs to Chitkara University. Other campuses show the same seeded scenario.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

function NotificationsBell({ unread }: { unread: number }) {
  const { state, readNotifications } = useApp();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative grid size-8 place-items-center rounded-md text-ink-600 transition-colors hover:bg-ink/5"
        aria-label="Notifications"
      >
        <Bell className="size-[17px]" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 grid min-w-[14px] place-items-center rounded-full bg-orange px-1 font-mono text-[8.5px] font-bold leading-[14px] text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <button className="fixed inset-0 z-40 cursor-default" aria-label="Close notifications" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 z-50 w-[330px] overflow-hidden rounded-[10px] border border-line bg-paper shadow-pop">
            <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
              <p className="text-[12px] font-semibold">Notifications</p>
              <button onClick={readNotifications} className="text-[11px] font-medium text-orange hover:text-orange-dark">
                Mark all read
              </button>
            </div>
            <div className="max-h-[350px] divide-y divide-line overflow-y-auto">
              {state.notifications.slice(0, 8).map((n) => (
                <div key={n.id} className={cn("px-3.5 py-3", !n.read && "bg-orange-tint/25")}>
                  <div className="flex items-start gap-2">
                    <span
                      className={cn(
                        "mt-1 size-1.5 shrink-0 rounded-full",
                        n.tone === "success" ? "bg-positive" : n.tone === "warn" ? "bg-warn" : "bg-ink-600",
                      )}
                    />
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold leading-snug">{n.title}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{n.body}</p>
                      <p className="mt-1 text-[10px] text-muted/80">{relativeTime(n.at)}</p>
                    </div>
                  </div>
                </div>
              ))}
              {state.notifications.length === 0 && (
                <p className="px-4 py-8 text-center text-[12px] text-muted">No notifications yet.</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function RoleSwitcher({ current, onSwitch }: { current: Role; onSwitch: (role: Role) => void }) {
  const [open, setOpen] = useState(false);
  const { state, setStudent } = useApp();
  const student = state.students.find((s) => s.id === state.currentStudentId);
  const label = current === "student" ? student?.name ?? "Student" : ROLE_META[current].label;

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex h-8 items-center gap-1.5 rounded-md border border-line pl-1 pr-1.5 transition-colors hover:border-ink/30"
        aria-label="Switch role"
      >
        <Avatar name={current === "student" ? student?.name ?? "Student" : label} className="size-6 text-[9px]" />
        <span className="hidden max-w-[110px] truncate text-[11.5px] font-medium text-ink-600 sm:block">{label}</span>
        <ChevronDown className="size-3.5 text-muted" />
      </button>
      {open && (
        <>
          <button className="fixed inset-0 z-40 cursor-default" aria-label="Close role menu" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 z-50 w-[280px] rounded-[10px] border border-line bg-paper p-1.5 shadow-pop">
            <p className="px-2.5 py-1.5 text-[10px] uppercase tracking-[0.1em] text-muted">Switch demo role</p>
            {(Object.keys(ROLE_META) as Role[]).map((role) => {
              const Icon = ROLE_META[role].icon;
              const active = role === current;
              return (
                <button
                  key={role}
                  onClick={() => {
                    setOpen(false);
                    onSwitch(role);
                  }}
                  className={cn(
                    "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-sand",
                    active && "bg-sand/70",
                  )}
                >
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md border border-line bg-paper text-ink-600">
                    <Icon className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                      {ROLE_META[role].label}
                      {active && <Check className="size-3 text-orange" />}
                    </span>
                    <span className="block text-[10.5px] leading-snug text-muted">{ROLE_META[role].description}</span>
                  </span>
                </button>
              );
            })}
            <div className="mt-1 border-t border-line px-2.5 pb-1 pt-2">
              <p className="mb-1.5 text-[10px] uppercase tracking-[0.1em] text-muted">Demo student</p>
              <select
                value={state.currentStudentId}
                onChange={(e) => setStudent(e.target.value)}
                className="h-8 w-full rounded-md border border-line bg-paper px-2 text-[11.5px] text-ink-600"
              >
                {state.students.slice(0, 30).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.rollNo.slice(-3)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function DemoToolsDialog({
  open,
  onClose,
  role,
}: {
  open: boolean;
  onClose: () => void;
  role: Role;
}) {
  const { state, simulateCheckIns, simulatePurchases, resetDemo, setRole } = useApp();
  const router = useRouter();
  const event = state.events.find((e) => e.id === DEMO_EVENT_ID);
  const lunch = state.checkIns.filter((c) => c.eventId === DEMO_EVENT_ID && c.meal === "collect").length;
  const liveOffer = state.offers.find((o) => o.eventId === DEMO_EVENT_ID && o.status === "live");

  const steps = [
    {
      phase: "01",
      title: "Booking",
      body: "Open the organiser dashboard: 60 guaranteed + 20 flexible at ₹6,200 against ₹8,000 fixed.",
      href: "/demo/organiser/dashboard",
    },
    {
      phase: "02",
      title: "Live check-in",
      body: "Run the gate simulation until 68 lunch requests, then lock the final quantity.",
      href: "/demo/organiser/check-in",
    },
    {
      phase: "03",
      title: "Surplus market",
      body: "Restaurant releases 12 slots at ₹80. Students buy, kitchen reaches 73 meals.",
      href: "/demo/restaurant/capacity",
    },
    {
      phase: "04",
      title: "Impact",
      body: "Analytics shows ₹8,000 fixed vs ₹7,000 FlexiFest — ₹1,000 saved.",
      href: "/demo/organiser/analytics",
    },
  ];

  function go(href: string) {
    setRole(href.startsWith("/demo/student") ? "student" : href.startsWith("/demo/restaurant") ? "restaurant" : "organiser");
    onClose();
    router.push(href);
  }

  return (
    <Dialog open={open} onClose={onClose} title="Demo tools" description="A repeatable 90-second walkthrough on shared live state." size="lg">
      <div className="space-y-4">
        <div className="rounded-[8px] border border-line bg-sand/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[12px] font-semibold text-ink">{event?.name}</p>
              <p className="num mt-0.5 text-[11px] leading-relaxed text-muted">
                {lunch} lunch requests · {event?.guaranteedMeals ?? 0} guaranteed + {event?.flexibleCapacity ?? 0} flexible
                <span className="block">
                  {liveOffer
                    ? `${liveOffer.slotsRemaining} of ${liveOffer.slots} surplus slots left`
                    : "No surplus offer live yet"}
                </span>
              </p>
            </div>
            <Badge tone="orange" dot>
              {role} view
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button variant="secondary" onClick={simulateCheckIns} className="justify-start">
            Simulate gate check-ins → 68 lunches
          </Button>
          <Button variant="secondary" onClick={() => simulatePurchases(5)} className="justify-start">
            Simulate 5 discounted purchases
          </Button>
          <Button variant="ghost" onClick={() => go("/demo/organiser/check-in")} className="justify-start">
            Go to live check-in
          </Button>
          <Button variant="ghost" onClick={() => go("/demo/restaurant/capacity")} className="justify-start">
            Go to capacity release
          </Button>
        </div>

        <div>
          <p className="label-xs mb-2">Walkthrough</p>
          <div className="space-y-1.5">
            {steps.map((step) => (
              <button
                key={step.phase}
                onClick={() => go(step.href)}
                className="flex w-full items-start gap-3 rounded-[8px] border border-line px-3 py-2.5 text-left transition-colors hover:border-ink/25 hover:bg-sand/60"
              >
                <span className="num mt-0.5 text-[11px] font-semibold text-orange">{step.phase}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold text-ink">{step.title}</span>
                  <span className="block text-[11px] leading-relaxed text-muted">{step.body}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-line pt-3">
          <p className="max-w-[320px] text-[10.5px] leading-relaxed text-muted">
            All actions change the shared demo state in this browser and persist in LocalStorage.
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              resetDemo();
              onClose();
            }}
          >
            Reset demo data
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
