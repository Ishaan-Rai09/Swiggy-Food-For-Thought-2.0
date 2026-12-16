"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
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
  LogOut,
  Menu,
  Plus,
  Plug,
  QrCode,
  ScanLine,
  Settings,
  ShoppingBag,
  Store,
  Ticket,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import type { Role } from "@/lib/types";
import { ROLE_LABEL, roleHome } from "@/lib/role";
import { cn, relativeTime } from "@/lib/utils";
import { useReal } from "@/lib/real/store";
import { Avatar, Badge, Dialog } from "../real/ui";
import { InstallButton } from "../pwa";

const NAV: Record<Role, { href: string; label: string; icon: LucideIcon; exact?: boolean }[]> = {
  organiser: [
    { href: "/organiser", label: "Overview", icon: LayoutDashboard, exact: true },
    { href: "/organiser/events", label: "My Events", icon: CalendarDays },
    { href: "/organiser/events/new", label: "Create Event", icon: Plus, exact: true },
    { href: "/organiser/check-in", label: "Live Check-in", icon: ScanLine },
    { href: "/organiser/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/organiser/settings", label: "Settings", icon: Settings },
  ],
  student: [
    { href: "/student", label: "Home", icon: Home, exact: true },
    { href: "/student/offers", label: "Surplus Meals", icon: ShoppingBag },
    { href: "/student/orders", label: "My Meals", icon: Ticket },
  ],
  restaurant: [
    { href: "/restaurant", label: "Overview", icon: LayoutDashboard, exact: true },
    { href: "/restaurant/orders", label: "Event Bookings", icon: CalendarDays },
    { href: "/restaurant/kitchen", label: "Kitchen Queue", icon: ChefHat },
    { href: "/restaurant/capacity", label: "Capacity", icon: Store },
    { href: "/restaurant/pickups", label: "Pickups", icon: QrCode },
    { href: "/restaurant/earnings", label: "Earnings", icon: Wallet },
    { href: "/restaurant/swiggy", label: "Swiggy Link", icon: Plug },
  ],
};

function isActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  if (href === "/organiser/events") return pathname === href || /^\/organiser\/events\/(?!new)/.test(pathname);
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function RealShell({ role, children }: { role: Role; children: React.ReactNode }) {
  const { state, switchRole, logout } = useReal();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);

  const meta = state?.meta.user;
  const unread = state?.notifications.filter((n) => !n.read).length ?? 0;
  const restaurant = state?.restaurants.find((r) => r.id === state.currentRestaurantId);
  const roles = meta?.roles ?? [];
  const workspace =
    role === "restaurant" ? restaurant?.name ?? "Partner kitchen" : role === "organiser" ? "Campus events desk" : "Student pass";
  const workspaceSub =
    role === "restaurant"
      ? restaurant?.area ?? "Swiggy partner"
      : role === "organiser"
        ? meta?.campus ?? "Campus"
        : meta?.email ?? "";

  return (
    <div className="min-h-dvh bg-ivory">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] flex-col overflow-hidden bg-ink lg:flex">
        <span className="pointer-events-none absolute -left-24 -top-24 size-[260px] rounded-full bg-orange/20 blur-[90px]" aria-hidden />
        <span className="pointer-events-none absolute inset-0 real-hairline-dark" aria-hidden />
        <SidebarContent role={role} pathname={pathname} workspace={workspace} workspaceSub={workspaceSub} onDemo={() => setDemoOpen(true)} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[280px] flex-col overflow-hidden bg-ink">
            <span className="pointer-events-none absolute -left-24 -top-24 size-[260px] rounded-full bg-orange/20 blur-[90px]" aria-hidden />
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 z-10 rounded-full p-1.5 text-ivory/60 hover:bg-white/10 hover:text-ivory"
              aria-label="Close menu"
            >
              <X className="size-4" />
            </button>
            <SidebarContent
              role={role}
              pathname={pathname}
              workspace={workspace}
              workspaceSub={workspaceSub}
              onNavigate={() => setMobileOpen(false)}
              onDemo={() => {
                setMobileOpen(false);
                setDemoOpen(true);
              }}
            />
          </aside>
        </div>
      )}

      <div className="lg:pl-[252px]">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-ivory px-3 sm:px-6">
          <button
            className="rounded-full p-2 text-ink-600 hover:bg-ink/5 lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="size-[18px]" />
          </button>
          <div className="flex min-w-0 items-center gap-2.5 text-[11.5px] text-muted">
            <span className="hidden items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-600 sm:inline-flex">
              <span className="size-1.5 rounded-full bg-orange real-pulse-dot" />
              {ROLE_LABEL[role]}
            </span>
            <span className="truncate font-medium text-ink-600">
              {role === "restaurant" ? restaurant?.name ?? "Kitchen" : meta?.name ?? ROLE_LABEL[role]}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <div className="hidden sm:block">
              <InstallButton compact />
            </div>

            <div className="relative">
              <button
                onClick={() => setBellOpen((v) => !v)}
                className="relative grid size-9 place-items-center rounded-full text-ink-600 transition-colors hover:bg-ink/[0.06]"
                aria-label="Notifications"
              >
                <Bell className="size-[17px]" />
                {unread > 0 && (
                  <span className="absolute right-1 top-1 grid min-w-[15px] place-items-center rounded-full bg-orange px-1 font-mono text-[8.5px] font-bold leading-[15px] text-white">
                    {unread}
                  </span>
                )}
              </button>
              {bellOpen && (
                <>
                  <button className="fixed inset-0 z-40 cursor-default" aria-label="Close notifications" onClick={() => setBellOpen(false)} />
                  <div className="absolute right-0 top-11 z-50 w-[320px] overflow-hidden rounded-[20px] border border-line bg-paper shadow-pop">
                    <div className="flex items-center justify-between border-b border-line px-4 py-3">
                      <p className="font-grotesk text-[13px] font-semibold">Notifications</p>
                      <button
                        onClick={async () => {
                          await fetch("/api/action", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ type: "readNotifications", payload: {} }),
                          });
                          window.dispatchEvent(new Event("focus"));
                          setBellOpen(false);
                        }}
                        className="text-[11px] font-semibold text-orange hover:text-orange-dark"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-[350px] divide-y divide-line overflow-y-auto">
                      {(state?.notifications ?? []).slice(0, 8).map((n) => (
                        <div key={n.id} className={cn("px-4 py-3", !n.read && "bg-orange-tint/30")}>
                          <p className="text-[12px] font-semibold leading-snug">{n.title}</p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{n.body}</p>
                          <p className="mt-1 text-[10px] text-muted/80">{relativeTime(n.at)}</p>
                        </div>
                      ))}
                      {(state?.notifications ?? []).length === 0 && (
                        <p className="px-4 py-8 text-center text-[12px] text-muted">No notifications yet.</p>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                className="flex h-9 items-center gap-1.5 rounded-full border border-line bg-paper pl-1 pr-2 transition-colors hover:border-ink/30"
                aria-label="Account menu"
              >
                <Avatar name={meta?.name ?? "User"} className="size-7 text-[9.5px]" />
                <span className="hidden max-w-[110px] truncate text-[11.5px] font-medium text-ink-600 sm:block">{meta?.name ?? "Account"}</span>
                <ChevronDown className="size-3.5 text-muted" />
              </button>
              {menuOpen && (
                <>
                  <button className="fixed inset-0 z-40 cursor-default" aria-label="Close account menu" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 top-11 z-50 w-[272px] rounded-[20px] border border-line bg-paper p-2 shadow-pop">
                    <div className="border-b border-line px-3 pb-3 pt-2">
                      <p className="truncate font-grotesk text-[13.5px] font-semibold text-ink">{meta?.name}</p>
                      <p className="truncate text-[11px] text-muted">{meta?.email}</p>
                      <Badge tone="orange" className="mt-2">{ROLE_LABEL[role]}</Badge>
                    </div>
                    <p className="real-eyebrow px-3 pb-1 pt-2.5 text-muted">Your roles</p>
                    {roles.map((r) => (
                      <button
                        key={r}
                        onClick={() => {
                          setMenuOpen(false);
                          if (r !== role) void switchRole(r);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[12.5px] hover:bg-sand",
                          r === role && "bg-sand/70",
                        )}
                      >
                        <span className={r === role ? "font-semibold text-ink" : "text-ink-600"}>{ROLE_LABEL[r]}</span>
                        {r === role && <Check className="size-3.5 text-orange" />}
                      </button>
                    ))}
                    <Link
                      href="/onboarding"
                      onClick={() => setMenuOpen(false)}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[12px] font-semibold text-orange hover:bg-sand"
                    >
                      <Plus className="size-3.5" /> Add another role
                    </Link>
                    <div className="mt-1 border-t border-line pt-1">
                      <button
                        onClick={() => {
                          setMenuOpen(false);
                          void logout();
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[12.5px] text-ink-600 hover:bg-sand"
                      >
                        <LogOut className="size-3.5" /> Sign out
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <motion.main
          key={pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10"
        >
          {children}
        </motion.main>
      </div>

      <Dialog
        open={demoOpen}
        onClose={() => setDemoOpen(false)}
        title="Open the demo"
        description="The original browser-only walkthrough lives at /demo. It uses LocalStorage and does not touch your real data."
      >
        <div className="space-y-4">
          <p className="text-[12.5px] leading-relaxed text-ink-600">
            Use the demo for the guided 90-second pitch: 100 registered, 80 confirmed, 68 meal requests, 12 released slots, 5 purchases, 73 meals, ₹7,000 vs ₹8,000.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/demo"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-orange bg-orange px-5 text-[13.5px] font-semibold text-white hover:bg-orange-dark"
            >
              <FlaskConical className="size-4" /> Open /demo
            </Link>
            <button
              onClick={() => setDemoOpen(false)}
              className="inline-flex h-10 items-center rounded-full border border-line-strong bg-paper px-5 text-[13.5px] font-semibold text-ink hover:bg-sand"
            >
              Close
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

function SidebarContent({
  role,
  pathname,
  workspace,
  workspaceSub,
  onNavigate,
  onDemo,
}: {
  role: Role;
  pathname: string;
  workspace: string;
  workspaceSub: string;
  onNavigate?: () => void;
  onDemo: () => void;
}) {
  const nav = NAV[role];
  return (
    <>
      <div className="relative flex items-center gap-3 px-6 pt-6">
        <Link href={roleHome(role)} onClick={onNavigate} className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-[12px] bg-orange font-grotesk text-[16px] font-bold text-white shadow-[0_8px_20px_-8px_rgba(243,107,53,0.8)]">F</span>
          <span>
            <span className="block font-grotesk text-[16px] font-semibold leading-tight tracking-[-0.02em] text-ivory">FlexiFest</span>
            <span className="block font-mono text-[9px] uppercase tracking-[0.18em] text-ivory/40">by Swiggy</span>
          </span>
        </Link>
      </div>

      <div className="relative mx-4 mt-7 rounded-[16px] border border-white/10 bg-white/[0.045] px-4 py-3.5">
        <p className="real-eyebrow flex items-center gap-1.5 text-orange">
          <span className="size-1.5 rounded-full bg-orange real-pulse-dot" />
          {ROLE_LABEL[role]}
        </p>
        <p className="mt-2 truncate font-grotesk text-[14px] font-semibold text-ivory">{workspace}</p>
        <p className="mt-0.5 truncate text-[10.5px] text-ivory/45">{workspaceSub}</p>
      </div>

      <p className="real-eyebrow relative mt-7 px-6 text-ivory/30">Workspace</p>
      <nav className="relative mt-2 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {nav.map((item, index) => {
          const Icon = item.icon;
          const active = isActive(pathname, item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-[13px] transition-all duration-200",
                active
                  ? "bg-ivory font-semibold text-ink shadow-[0_12px_30px_-16px_rgba(0,0,0,0.7)]"
                  : "text-ivory/65 hover:bg-white/[0.06] hover:text-ivory",
              )}
            >
              <Icon className={cn("size-4 shrink-0", active ? "text-orange" : "text-ivory/40 group-hover:text-ivory/80")} />
              <span className="flex-1">{item.label}</span>
              <span className={cn("font-mono text-[9px] tracking-wider", active ? "text-muted" : "text-ivory/25")}>
                {String(index + 1).padStart(2, "0")}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="relative border-t border-white/10 px-5 py-4">
        <button onClick={onDemo} className="flex w-full items-center gap-2 text-[11px] font-medium text-ivory/55 transition-colors hover:text-ivory">
          <FlaskConical className="size-3.5" /> Open the original demo
        </button>
        <p className="mt-2.5 text-[10px] leading-relaxed text-ivory/35">
          Real data is stored in MongoDB. Every action is checked on the server against your signed-in role.
        </p>
      </div>
    </>
  );
}
