"use client";

import Link from "next/link";
import { ExternalLink, Plus } from "lucide-react";
import { Badge, Button, Card, CardHeader } from "@/components/real/ui";
import { PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { ROLE_LABEL } from "@/lib/role";

export default function OrganiserSettingsPage() {
  const { state, loading, switchRole } = useReal();
  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading settings…</div>;
  const meta = state.meta;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="Account and integrations"
        description="Manage your account, roles and connected services."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader eyebrow="Account" title={meta.user.name} description={meta.user.email} />
            <div className="space-y-3 px-5 py-4">
              <div>
                <p className="real-eyebrow mb-1.5">Roles on this account</p>
                <div className="flex flex-wrap gap-1.5">
                  {meta.user.roles.map((r) => (
                    <Badge key={r} tone={r === meta.user.activeRole ? "orange" : "neutral"} dot={r === meta.user.activeRole}>
                      {ROLE_LABEL[r]}
                    </Badge>
                  ))}
                </div>
              </div>
              {meta.user.roles.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {meta.user.roles
                    .filter((r) => r !== meta.user.activeRole)
                    .map((r) => (
                      <Button key={r} size="sm" variant="secondary" onClick={() => void switchRole(r)}>
                        Switch to {ROLE_LABEL[r]}
                      </Button>
                    ))}
                </div>
              )}
              <Link href="/onboarding" className="inline-flex items-center gap-1.5 text-[12px] font-medium text-orange hover:text-orange-dark">
                <Plus className="size-3.5" /> Add another role
              </Link>
            </div>
          </Card>

          <Card>
            <CardHeader eyebrow="Integrations" title="Connected services" />
            <div className="space-y-2 px-5 py-4 text-[12px]">
              <div className="flex items-center justify-between"><span className="text-muted">Google sign-in</span><Badge tone={meta.config.google ? "positive" : "warn"} dot>{meta.config.google ? "Active" : "Unavailable"}</Badge></div>
              <div className="flex items-center justify-between"><span className="text-muted">Event and student checkout</span><Badge tone="positive" dot>Test mode</Badge></div>
              <div className="flex items-center justify-between"><span className="text-muted">Your Swiggy account</span><Badge tone={meta.swiggy.connected ? "positive" : "neutral"} dot>{meta.swiggy.connected ? "Connected" : "Not connected"}</Badge></div>
              <p className="pt-1 text-[10.5px] leading-relaxed text-muted">
                Connect Swiggy from the Swiggy page to import real menus and place real Swiggy orders. Event bills and student purchases use the FlexiFest test checkout and move no real money.
              </p>
              <Link href="/organiser/swiggy" className="inline-flex items-center gap-1.5 pt-1 text-[12px] font-medium text-orange hover:text-orange-dark">
                Open Swiggy link <ExternalLink className="size-3.5" />
              </Link>
            </div>
          </Card>
        </div>

        <Card>
          <CardHeader eyebrow="How access works" title="Sign-in and privacy" />
          <div className="space-y-2.5 px-5 py-4 text-[12px] leading-relaxed text-ink-600">
            <p><span className="font-semibold text-ink">Google sign-in</span> confirms your identity and email address. No password is stored.</p>
            <p><span className="font-semibold text-ink">Organiser</span>: you see and change only your own events, kitchens, offers, orders and payments.</p>
            <p><span className="font-semibold text-ink">Student</span>: students see campus events and only their own tickets, orders and check-ins.</p>
            <p><span className="font-semibold text-ink">Swiggy</span>: your Swiggy connection is private to your organiser account. Students and other organisers never see it.</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
