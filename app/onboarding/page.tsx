"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChefHat, Ticket, Users, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, Field, Input, Select } from "@/components/real/ui";
import { CAMPUSES } from "@/lib/seed";
import { ROLE_HOME, ROLE_LABEL, roleHome } from "@/lib/role";
import { cn } from "@/lib/utils";
import type { Role } from "@/lib/types";

interface SessionUser {
  id: string;
  name: string;
  email: string;
  roles: Role[];
  activeRole: Role | null;
  profile: { campus?: string; rollNo?: string; department?: string; year?: string; phone?: string };
  restaurantId?: string | null;
}

const ROLE_CARDS: { role: Role; icon: LucideIcon; tagline: string; description: string }[] = [
  {
    role: "student",
    icon: Ticket,
    tagline: "You never pay in the app",
    description: "Open to everyone. Confirm attendance, check in, pick lunch or skip and claim surplus meals.",
  },
  {
    role: "organiser",
    icon: Users,
    tagline: "Own the event and the bill",
    description: "Create events, track check-ins, lock the final count and pay the partner kitchen. The first organiser needs no invite code.",
  },
  {
    role: "restaurant",
    icon: ChefHat,
    tagline: "Swiggy partner kitchen",
    description: "Accept final orders, manage the kitchen queue, release unused slots and redeem tokens. The first partner needs no invite code.",
  },
];

const YEARS = ["1st year", "2nd year", "3rd year", "4th year", "Postgraduate"];

export default function OnboardingPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Role | "">("");
  const [form, setForm] = useState<Record<string, string>>({
    rollNo: "",
    department: "",
    year: YEARS[0],
    campus: CAMPUSES[0],
    inviteCode: "",
    setupCode: "",
    restaurantName: "",
    area: "",
    cuisine: "",
    phone: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((json: { user: SessionUser | null }) => {
        if (!json.user) {
          router.replace("/login");
          return;
        }
        setUser(json.user);
        setForm((f) => ({ ...f, campus: json.user?.profile?.campus || CAMPUSES[0] }));
        const missing = ROLE_CARDS.find((c) => !json.user?.roles.includes(c.role));
        setSelected(json.user.roles.length === 0 ? "" : missing?.role ?? "");
        setLoading(false);
      })
      .catch(() => router.replace("/login"));
  }, [router]);

  const missingRoles = useMemo(() => ROLE_CARDS.filter((c) => !user?.roles.includes(c.role)), [user]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) {
      setError("Choose a role first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: selected, inviteCode: form.inviteCode, setupCode: form.setupCode, profile: form }),
      });
      const json = (await res.json()) as { ok: boolean; redirect?: string; message?: string };
      if (!json.ok) {
        setError(json.message ?? "Could not save your role.");
        setBusy(false);
        return;
      }
      window.location.assign(json.redirect || "/");
    } catch {
      setError("Network error. Try again.");
      setBusy(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="grid min-h-dvh place-items-center bg-ivory text-[12.5px] text-muted">Loading your account…</div>
    );
  }

  return (
    <div className="min-h-dvh bg-ivory px-5 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-[940px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-[10px] bg-orange font-grotesk text-[15px] font-bold text-white">F</span>
            <span className="font-grotesk text-[16px] font-semibold tracking-[-0.02em]">FlexiFest</span>
          </Link>
          {user.roles.length > 0 && (
            <Link href={roleHome(user.activeRole)} className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-orange hover:text-orange-dark">
              Back to {ROLE_LABEL[user.activeRole ?? user.roles[0]]} <ArrowRight className="size-3.5" />
            </Link>
          )}
        </div>

        <div className="mt-10">
          <p className="real-eyebrow flex items-center gap-2 text-orange-dark">
            <span className="inline-block h-px w-5 bg-orange" /> Signed in as {user.email}
          </p>
          <h1 className="real-display mt-4 max-w-[760px] text-[34px] text-ink sm:text-[44px]">
            {user.roles.length === 0 ? (
              <>
                Welcome, {user.name.split(" ")[0]}. How will you use <span className="font-serif-accent normal-case text-orange">FlexiFest</span>?
              </>
            ) : (
              "Add another role"
            )}
          </h1>
          <p className="mt-3 max-w-[620px] text-[13.5px] leading-relaxed text-ink-600">
            Google confirms your identity. Your role is saved in MongoDB and every page checks it on the server. You can switch
            roles later from the account menu.
          </p>
        </div>

        {user.roles.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="text-[11.5px] text-muted">Current roles:</span>
            {user.roles.map((r) => (
              <Badge key={r} tone="orange">{ROLE_LABEL[r]}</Badge>
            ))}
            <Link href={ROLE_HOME[user.roles[0]]} className="text-[11.5px] text-muted underline-offset-2 hover:text-ink hover:underline">
              Open my workspace
            </Link>
          </div>
        )}

        <form onSubmit={submit} className="mt-8 space-y-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {missingRoles.map((card, i) => {
              const Icon = card.icon;
              const active = selected === card.role;
              return (
                <button
                  key={card.role}
                  type="button"
                  onClick={() => setSelected(card.role)}
                  aria-pressed={active}
                  className={cn(
                    "group flex flex-col rounded-[22px] border p-5 text-left transition-all duration-300",
                    active
                      ? "border-ink bg-ink text-ivory shadow-lift"
                      : "border-line bg-paper hover:border-ink/30 hover:shadow-[0_1px_2px_rgba(23,43,58,0.04),0_16px_36px_-24px_rgba(23,43,58,0.3)]",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className={cn("num text-[11px]", active ? "text-orange" : "text-muted")}>0{i + 1}</span>
                    <span
                      className={cn(
                        "grid size-9 place-items-center rounded-full border transition-colors",
                        active ? "border-orange/40 bg-orange text-white" : "border-line bg-sand text-ink-600",
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                  </div>
                  <p className={cn("mt-5 font-grotesk text-[19px] font-semibold tracking-[-0.02em]", active ? "text-ivory" : "text-ink")}>
                    {ROLE_LABEL[card.role]}
                  </p>
                  <p className={cn("mt-1 font-mono text-[9.5px] uppercase tracking-[0.1em]", active ? "text-orange" : "text-orange-dark")}>
                    {card.tagline}
                  </p>
                  <p className={cn("mt-2.5 text-[12px] leading-relaxed", active ? "text-ivory/60" : "text-muted")}>
                    {card.description}
                  </p>
                  {active && (
                    <span className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-orange px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.1em] text-white">
                      <Check className="size-3" /> Selected
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {missingRoles.length === 0 && (
            <Card className="px-5 py-5 text-[12.5px] text-muted">
              This account already has all three roles. Switch between them from the account menu in the header.
            </Card>
          )}

          {selected === "student" && (
            <Card>
              <div className="border-b border-line px-5 py-4 sm:px-6 sm:py-5">
                <p className="real-eyebrow text-orange-dark">Student</p>
                <h2 className="mt-1.5 font-grotesk text-[17px] font-semibold tracking-[-0.02em]">Student profile</h2>
                <p className="mt-1 text-[12px] text-muted">This is printed on your check-in pass and shown to the organiser desk.</p>
              </div>
              <div className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2 sm:px-6">
                <Field label="Roll number">
                  <Input value={form.rollNo} onChange={(e) => setForm({ ...form, rollNo: e.target.value })} placeholder="STU-2026-014" required />
                </Field>
                <Field label="Department">
                  <Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} placeholder="B.Tech CSE" required />
                </Field>
                <Field label="Year">
                  <Select value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })}>
                    {YEARS.map((y) => (
                      <option key={y}>{y}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Campus">
                  <Select value={form.campus} onChange={(e) => setForm({ ...form, campus: e.target.value })}>
                    {CAMPUSES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </Field>
              </div>
            </Card>
          )}

          {selected === "organiser" && (
            <Card>
              <div className="border-b border-line px-5 py-4 sm:px-6 sm:py-5">
                <p className="real-eyebrow text-orange-dark">Organiser</p>
                <h2 className="mt-1.5 font-grotesk text-[17px] font-semibold tracking-[-0.02em]">Organiser workspace</h2>
                <p className="mt-1 text-[12px] text-muted">
                  The very first organiser account needs the server setup code. Later organisers need a single-use invite code from an existing organiser.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2 sm:px-6">
                <Field label="Campus">
                  <Select value={form.campus} onChange={(e) => setForm({ ...form, campus: e.target.value })}>
                    {CAMPUSES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Setup code" hint="First organiser only">
                  <Input value={form.setupCode} onChange={(e) => setForm({ ...form, setupCode: e.target.value })} placeholder="From the server admin" autoComplete="off" />
                </Field>
                <Field label="Invite code" hint="Later organisers only">
                  <Input value={form.inviteCode} onChange={(e) => setForm({ ...form, inviteCode: e.target.value.toUpperCase() })} placeholder="FF-XXXXXX" />
                </Field>
              </div>
            </Card>
          )}

          {selected === "restaurant" && (
            <Card>
              <div className="border-b border-line px-5 py-4 sm:px-6 sm:py-5">
                <p className="real-eyebrow text-orange-dark">Swiggy partner</p>
                <h2 className="mt-1.5 font-grotesk text-[17px] font-semibold tracking-[-0.02em]">Partner kitchen profile</h2>
                <p className="mt-1 text-[12px] text-muted">
                  The very first partner kitchen needs the server setup code. Later partners need a single-use invite code from an organiser.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2 sm:px-6">
                <Field label="Kitchen name">
                  <Input value={form.restaurantName} onChange={(e) => setForm({ ...form, restaurantName: e.target.value })} placeholder="Campus Kitchen Co." required />
                </Field>
                <Field label="Area">
                  <Input value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="Chitkara University Gate 2" required />
                </Field>
                <Field label="Cuisine">
                  <Input value={form.cuisine} onChange={(e) => setForm({ ...form, cuisine: e.target.value })} placeholder="North Indian · Multi-cuisine" />
                </Field>
                <Field label="Phone">
                  <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98xxx xxxxx" required />
                </Field>
                <Field label="Setup code" hint="First partner kitchen only">
                  <Input value={form.setupCode} onChange={(e) => setForm({ ...form, setupCode: e.target.value })} placeholder="From the server admin" autoComplete="off" />
                </Field>
                <Field label="Invite code" hint="Later partners only">
                  <Input value={form.inviteCode} onChange={(e) => setForm({ ...form, inviteCode: e.target.value.toUpperCase() })} placeholder="FF-XXXXXX" />
                </Field>
              </div>
            </Card>
          )}

          {error && (
            <p role="alert" className="rounded-[16px] border border-danger/30 bg-danger-tint px-4 py-3 text-[12px] leading-relaxed text-danger">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <p className="max-w-[430px] text-[11px] leading-relaxed text-muted">
              Role changes are stored on your user record in MongoDB and re-checked on every API request.
            </p>
            <Button type="submit" size="lg" loading={busy} disabled={!selected}>
              Continue to {selected ? ROLE_LABEL[selected] : "workspace"} <ArrowRight className="size-4" />
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
