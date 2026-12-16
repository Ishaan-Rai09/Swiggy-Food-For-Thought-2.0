"use client";

import Link from "next/link";
import { Check, Copy, KeyRound, Plus, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, CardHeader, Field, Input, Select } from "@/components/real/ui";
import { PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { ROLE_LABEL } from "@/lib/role";

export default function OrganiserSettingsPage() {
  const { state, loading, act, toast, switchRole } = useReal();
  const [role, setRole] = useState<"organiser" | "restaurant">("restaurant");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");

  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading settings…</div>;
  const meta = state.meta;

  async function createInvite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const result = await act("createInvite", { role, note });
    setBusy(false);
    if (result.ok) {
      setNote("");
      toast("Invite code created", "success", "Share it with the organiser or partner. It works once and expires in 7 days.");
    }
  }

  function copy(code: string) {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(code);
      window.setTimeout(() => setCopied(""), 1800);
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Settings" title="Account, roles and invites" description="Roles are assigned once and checked on the server. Invite codes let an organiser add other organisers and Swiggy partner kitchens." />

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
            <CardHeader eyebrow="Integrations" title="What is configured" />
            <div className="space-y-2 px-5 py-4 text-[12px]">
              <div className="flex items-center justify-between"><span className="text-muted">MongoDB</span><Badge tone={meta.config.mongo ? "positive" : "danger"} dot>{meta.config.mongo ? "Connected" : "Missing MONGODB_URI"}</Badge></div>
              <div className="flex items-center justify-between"><span className="text-muted">Google sign-in</span><Badge tone={meta.config.google ? "positive" : "warn"} dot>{meta.config.google ? "Configured" : "Missing keys"}</Badge></div>
              <div className="flex items-center justify-between"><span className="text-muted">Online checkout</span><Badge tone="positive" dot>Sandbox mode · always on</Badge></div>
              <div className="flex items-center justify-between"><span className="text-muted">Session secret</span><Badge tone={meta.config.auth ? "positive" : "danger"} dot>{meta.config.auth ? "Strong secret set" : "Missing or too short"}</Badge></div>
              <div className="flex items-center justify-between"><span className="text-muted">Your Swiggy account</span><Badge tone={meta.swiggy.connected ? "positive" : "neutral"} dot>{meta.swiggy.connected ? "Connected" : "Not connected"}</Badge></div>
              <p className="pt-1 text-[10.5px] leading-relaxed text-muted">Partner kitchens connect their own Swiggy account from their workspace. Organisers pay partners through the sandbox online checkout or an offline payment the kitchen confirms. Students never pay.</p>
            </div>
          </Card>
        </div>

        <Card>
          <CardHeader eyebrow="Team access" title="Invite codes" description="Create a single-use code for a new organiser or Swiggy partner kitchen. Codes expire after 7 days." action={<Badge tone="orange"><KeyRound className="mr-1 inline size-3" />Organiser only</Badge>} />
          <form onSubmit={createInvite} className="grid grid-cols-1 gap-3 border-b border-line px-5 py-4 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
            <Field label="Role">
              <Select value={role} onChange={(e) => setRole(e.target.value as "organiser" | "restaurant")}>
                <option value="restaurant">Swiggy Partner</option>
                <option value="organiser">Event Organiser</option>
              </Select>
            </Field>
            <Field label="Note (optional)">
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="For the campus canteen team" maxLength={120} />
            </Field>
            <Button type="submit" loading={busy} icon={<Plus className="size-4" />}>
              Create code
            </Button>
          </form>

          {state.invites.length === 0 ? (
            <p className="px-5 py-8 text-center text-[12px] text-muted">No invite codes yet. Create one above.</p>
          ) : (
            <div className="divide-y divide-line">
              {state.invites.map((inv) => {
                const expired = new Date(inv.expiresAt).getTime() <= new Date(state.meta.serverTime).getTime();
                const used = Boolean(inv.usedAt);
                return (
                  <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="num rounded-[10px] border border-line bg-sand px-2 py-0.5 text-[12.5px] font-semibold tracking-wide">{inv.code}</span>
                        <Badge tone={inv.role === "restaurant" ? "orange" : "ink"}>{ROLE_LABEL[inv.role]}</Badge>
                        <Badge tone={used ? "neutral" : expired ? "danger" : "positive"} dot>{used ? "Used" : expired ? "Expired" : "Active"}</Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        {inv.note ? `${inv.note} · ` : ""}Created {new Date(inv.createdAt).toLocaleDateString("en-IN")} · Expires {new Date(inv.expiresAt).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                    {!used && !expired && (
                      <Button size="sm" variant="secondary" onClick={() => copy(inv.code)} icon={copied === inv.code ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}>
                        {copied === inv.code ? "Copied" : "Copy code"}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex items-start gap-2 border-t border-line bg-sand/40 px-5 py-3 text-[11px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
            Users enter the code on the onboarding screen after Google sign-in. The server checks the code, role and expiry before it adds the role.
          </div>
        </Card>
      </div>
    </div>
  );
}
