"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  ChefHat,
  Home,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Plug,
  Plus,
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
import { Avatar, Badge } from "../real/ui";
import { InstallButton } from "../pwa";

type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean };

const NAV: Record<Role, NavItem[]> = {
  organiser: [
    { href: "/organiser", label: "Overview", icon: LayoutDashboard, exact: true },
    { href: "/organiser/events", label: "My Events", icon: CalendarDays },
    { href: "/organiser/events/new", label: "Create Event", icon: Plus, exact: true },
    { href: "/organiser/check-in", label: "Live Check-in", icon: ScanLine },
    { href: "/organiser/bookings", label: "Event Bookings", icon: CalendarDays },
    { href: "/organiser/kitchen", label: "Kitchen Queue", icon: ChefHat },
    { href: "/organiser/capacity", label: "Surplus Offers", icon: Store },
    { href: "/organiser/pickups", label: "Pickups", icon: QrCode },
    { href: "/organiser/earnings", label: "Billing", icon: Wallet },
    { href: "/organiser/swiggy", label: "Swiggy Link", icon: Plug },
    { href: "/organiser/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/organiser/settings", label: "Settings", icon: Settings },
  ],
  student: [
    { href: "/student", label: "Home", icon: Home, exact: true },
    { href: "/student/offers", label: "Surplus Meals", icon: ShoppingBag },
    { href: "/student/orders", label: "My Meals", icon: Ticket },
  ],
};

/** Primary tabs shown in the fixed bottom bar on phones and in the installed app. */
const MOBILE_TABS: Record<Role, NavItem[]> = {
  organiser: [
    { href: "/organiser", label: "Home", icon: LayoutDashboard, exact: true },
    { href: "/organiser/events", label: "Events", icon: CalendarDays },
    { href: "/organiser/check-in", label: "Check-in", icon: ScanLine },
    { href: "/organiser/earnings", label: "Billing", icon: Wallet },
  ],
  student: [
    { href: "/student", label: "Home", icon: Home, exact: true },
    { href: "/student/offers", label: "Offers", icon: ShoppingBag },
    { href: "/student/orders", label: "Meals", icon: Ticket },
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
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  const meta = state?.meta.user;
  const unread = state?.notifications.filter((n) => !n.read).length ?? 0;
  const roles = meta?.roles ?? [];
  const workspace = role === "organiser" ? "Campus events desk" : "Student pass";
  const workspaceSub = role === "organiser" ? meta?.campus ?? "Campus" : meta?.email ?? "";
  const mobileTabs = MOBILE_TABS[role];
  const extraNav = NAV[role].filter((item) => !mobileTabs.some((tab) => tab.href === item.href));
  const moreActive = extraNav.some((item) => isActive(pathname, item.href, item.exact));

  return (
    <div className="min-h-dvh bg-ivory">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] flex-col overflow-hidden bg-ink lg:flex">
        <span className="pointer-events-none absolute -left-24 -top-24 size-[260px] rounded-full bg-orange/20 blur-[90px]" aria-hidden />
        <span className="pointer-events-none absolute inset-0 real-hairline-dark" aria-hidden />
        <SidebarContent role={role} pathname={pathname} workspace={workspace} workspaceSub={workspaceSub} />
      </aside>

      <div className="lg:pl-[252px]">
        <header className="pwa-safe-top sticky top-0 z-30 border-b border-line bg-ivory">
          <div className="flex h-16 items-center gap-2 px-3 sm:px-6">
            <Link
              href={roleHome(role)}
              className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-orange font-grotesk text-[14px] font-bold text-white lg:hidden"
              aria-label="FlexiFest home"
            >
              F
            </Link>
            <div className="flex min-w-0 items-center gap-2.5 text-[11.5px] text-muted">
              <span className="hidden items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-600 sm:inline-flex">
                <span className="size-1.5 rounded-full bg-orange real-pulse-dot" />
                {ROLE_LABEL[role]}
              </span>
              <span className="truncate font-medium text-ink-600">{meta?.name ?? ROLE_LABEL[role]}</span>
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              <div className="hidden sm:block">
                <InstallButton compact />
              </div>

              <div className="relative">
                <button
                  onClick={() => setBellOpen((v) => !v)}
                  className="relative grid size-10 place-items-center rounded-full text-ink-600 transition-colors hover:bg-ink/[0.06] sm:size-9"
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
                    <div className="absolute right-0 top-11 z-50 w-[320px] max-w-[calc(100vw-24px)] overflow-hidden rounded-[20px] border border-line bg-paper shadow-pop">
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
                  className="flex h-10 items-center gap-1.5 rounded-full border border-line bg-paper pl-1 pr-2 transition-colors hover:border-ink/30 sm:h-9"
                  aria-label="Account menu"
                >
                  <Avatar name={meta?.name ?? "User"} className="size-7 text-[9.5px]" />
                  <span className="hidden max-w-[110px] truncate text-[11.5px] font-medium text-ink-600 sm:block">{meta?.name ?? "Account"}</span>
                  <ChevronDownIcon />
                </button>
                {menuOpen && (
                  <>
                    <button className="fixed inset-0 z-40 cursor-default" aria-label="Close account menu" onClick={() => setMenuOpen(false)} />
                    <div className="absolute right-0 top-11 z-50 w-[272px] max-w-[calc(100vw-24px)] rounded-[20px] border border-line bg-paper p-2 shadow-pop">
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
                            "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[12.5px] hover:bg-sand sm:py-2",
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
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[12px] font-semibold text-orange hover:bg-sand sm:py-2"
                      >
                        <Plus className="size-3.5" /> Add another role
                      </Link>
                      <div className="mt-1 border-t border-line pt-1">
                        <button
                          onClick={() => {
                            setMenuOpen(false);
                            void logout();
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[12.5px] text-ink-600 hover:bg-sand sm:py-2"
                        >
                          <LogOut className="size-3.5" /> Sign out
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        <motion.main
          key={pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto w-full max-w-[1320px] px-4 pb-[calc(92px+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pt-8 lg:px-10 lg:pb-8"
        >
          {children}
        </motion.main>
      </div>

      {/* App-style bottom navigation for phones and installed PWA */}
      <nav
        className="pwa-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 shadow-[0_-8px_24px_-18px_rgba(23,43,58,0.45)] backdrop-blur lg:hidden"
        aria-label="Primary navigation"
      >
        <div className="mx-auto flex w-full max-w-xl items-stretch justify-between px-1.5 sm:px-3">
          {mobileTabs.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-[14px] px-1 py-1.5 text-[10.5px] font-medium transition-colors",
                  active ? "text-orange-dark" : "text-muted active:text-ink",
                )}
              >
                <span className={cn("grid h-6 w-10 place-items-center rounded-full transition-colors", active && "bg-orange-tint")}>
                  <Icon className="size-[19px]" />
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
          {extraNav.length > 0 && (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              aria-label="More pages"
              className={cn(
                "flex min-h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-[14px] px-1 py-1.5 text-[10.5px] font-medium transition-colors",
                moreActive || moreOpen ? "text-orange-dark" : "text-muted active:text-ink",
              )}
            >
              <span className={cn("grid h-6 w-10 place-items-center rounded-full transition-colors", (moreActive || moreOpen) && "bg-orange-tint")}>
                <MoreHorizontal className="size-[19px]" />
              </span>
              <span>More</span>
            </button>
          )}
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setMoreOpen(false)} aria-hidden />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More pages"
            className="pwa-safe-bottom absolute inset-x-0 bottom-0 max-h-[82dvh] overflow-y-auto rounded-t-[26px] border-t border-line bg-paper shadow-pop"
          >
            <div className="sticky top-0 z-10 bg-paper px-5 pb-3 pt-2.5">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" />
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="real-eyebrow text-orange-dark">{ROLE_LABEL[role]}</p>
                  <h2 className="mt-0.5 font-grotesk text-[18px] font-semibold tracking-[-0.02em] text-ink">More pages</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close menu"
                  className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-ink/5 hover:text-ink"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 px-4 pb-5 pt-1 min-[420px]:grid-cols-3">
              {extraNav.map((item) => {
                const Icon = item.icon;
                const active = isActive(pathname, item.href, item.exact);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-[76px] flex-col items-start justify-between gap-2 rounded-[16px] border p-3 text-left text-[12px] font-medium transition-colors",
                      active
                        ? "border-orange/40 bg-orange-tint text-orange-dark"
                        : "border-line bg-sand/45 text-ink-600 active:bg-sand",
                    )}
                  >
                    <span className={cn("grid size-8 place-items-center rounded-full", active ? "bg-orange text-white" : "bg-paper text-ink-600")}>
                      <Icon className="size-4" />
                    </span>
                    <span className="leading-snug">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ChevronDownIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-3.5 text-muted" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function SidebarContent({
  role,
  pathname,
  workspace,
  workspaceSub,
}: {
  role: Role;
  pathname: string;
  workspace: string;
  workspaceSub: string;
}) {
  const nav = NAV[role];
  return (
    <>
      <div className="relative flex items-center gap-3 px-6 pt-6">
        <Link href={roleHome(role)} className="flex items-center gap-3">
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
        {nav.map((item) => {
          const Icon = item.icon;
          const active = isActive(pathname, item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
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
            </Link>
          );
        })}
      </nav>

      <div className="relative border-t border-white/10 px-5 py-4">
        <p className="text-[10px] leading-relaxed text-ivory/35">
          Your events, passes and payments stay private to your account.
        </p>
      </div>
    </>
  );
}
