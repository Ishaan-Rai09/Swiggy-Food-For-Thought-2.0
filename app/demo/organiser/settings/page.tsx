"use client";

import { Bell, Building2, RotateCcw, Save, ShieldCheck, UserRound } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, CardHeader, Field, Input, Select, Switch } from "@/components/ui";
import { PageHeader } from "@/components/shared";
import { CAMPUSES } from "@/lib/seed";
import { useApp } from "@/lib/store";

export default function OrganiserSettingsPage() {
  const { state, setCampus, resetDemo, toast } = useApp();
  const [name, setName] = useState("Chitkara Campus Council");
  const [coordinator, setCoordinator] = useState("Ananya Sharma");
  const [email, setEmail] = useState("events@chitkara.edu.in");
  const [phone, setPhone] = useState("+91 98765 43210");
  const [saving, setSaving] = useState(false);
  const [prefs, setPrefs] = useState({
    checkInAlerts: true,
    deadlineReminders: true,
    kitchenUpdates: true,
    surplusDigest: false,
  });

  function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    window.setTimeout(() => {
      setSaving(false);
      toast("Profile saved", "success", "Organiser details updated for this demo session.");
    }, 450);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Organiser profile, notification preferences and demo data controls."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr]">
        <form onSubmit={saveProfile}>
          <Card>
            <CardHeader
              title="Organiser profile"
              description="Used on booking acknowledgements sent to kitchens."
              action={<Badge tone="neutral">Demo profile</Badge>}
            />
            <div className="grid grid-cols-1 gap-3.5 px-5 py-4 sm:grid-cols-2">
              <Field label="Organisation" className="sm:col-span-2">
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Lead coordinator">
                <Input value={coordinator} onChange={(e) => setCoordinator(e.target.value)} />
              </Field>
              <Field label="Contact number">
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Field label="Email">
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Default campus">
                <Select value={state.campus} onChange={(e) => setCampus(e.target.value)}>
                  {CAMPUSES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
              <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
                <UserRound className="size-3" /> Profile details stay in this browser for the demo.
              </p>
              <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
                Save profile
              </Button>
            </div>
          </Card>
        </form>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Notifications" description="What the organiser desk should alert you about." action={<Bell className="size-4 text-muted" />} />
            <div className="divide-y divide-line">
              {(
                [
                  { key: "checkInAlerts", label: "Live check-in milestones", hint: "When meal requests cross the guarantee" },
                  { key: "deadlineReminders", label: "Final quantity deadline", hint: "60 minutes and 15 minutes before lock" },
                  { key: "kitchenUpdates", label: "Kitchen acknowledgements", hint: "Accepted, rejected or cannot fulfil" },
                  { key: "surplusDigest", label: "Surplus sales digest", hint: "Daily summary of discounted student purchases" },
                ] as const
              ).map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-4 px-5 py-3">
                  <div>
                    <p className="text-[12px] font-medium text-ink">{item.label}</p>
                    <p className="text-[10.5px] text-muted">{item.hint}</p>
                  </div>
                  <Switch
                    label={item.label}
                    checked={prefs[item.key]}
                    onChange={(v) => setPrefs((p) => ({ ...p, [item.key]: v }))}
                  />
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Campus" action={<Building2 className="size-4 text-muted" />} />
            <div className="px-5 py-3.5">
              <p className="text-[12.5px] font-semibold">{state.campus}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                Seeded with 100 students, 80 attendance confirmations and 6 historical comparable events.
              </p>
            </div>
          </Card>

          <Card className="border-danger/25">
            <CardHeader title="Demo data" description="Reset returns the shared state to the opening scenario." />
            <div className="space-y-3 px-5 py-4">
              <div className="rounded-[8px] border border-line bg-sand/60 px-3 py-2.5 text-[11px] leading-relaxed text-muted">
                <p className="font-medium text-ink">Seeded scenario</p>
                <p className="mt-0.5">
                  Chitkara Tech Hackathon 2026 · 100 registered · 80 confirmed · 60 guaranteed · 20 flexible · ₹100 per
                  meal · ₹200 reservation fee · lock by 12:00 PM · lunch at 1:00 PM.
                </p>
              </div>
              <Button
                variant="secondary"
                icon={<RotateCcw className="size-4" />}
                onClick={resetDemo}
              >
                Reset demo data
              </Button>
              <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
                <ShieldCheck className="mt-0.5 size-3 shrink-0" />
                Resetting clears check-ins, locks, offers, purchases and notifications from this browser.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
