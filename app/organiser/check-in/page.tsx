"use client";

import Link from "next/link";
import { CheckCircle2, ChevronRight, QrCode, Search, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Select } from "@/components/real/ui";
import { EventStatusBadge, MetricCard, PageHeader } from "@/components/real/shared";
import { QrScanner } from "@/components/qr-scanner";
import { useReal } from "@/lib/real/store";
import { eventStats } from "@/lib/engine";
import { parseQr } from "@/lib/qr";
import { clock, dateLabel, timeOfDay } from "@/lib/utils";

interface Feedback {
  tone: "success" | "error";
  title: string;
  detail?: string;
}

export default function OrganiserCheckInPage() {
  const { state, loading, act, toast } = useReal();
  const [selectedId, setSelectedId] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<{ studentId: string; name: string; source: string } | null>(null);

  const events = useMemo(() => (state ? state.events.filter((e) => e.status === "confirmed") : []), [state]);
  const event = events.find((e) => e.id === selectedId) ?? events[0];

  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading check-in desk…</div>;

  if (events.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Live check-in" title="Gate desk" description="The desk is closed when there is no event with an open final count." />
        <Card>
          <EmptyState
            icon={<QrCode className="size-4" />}
            title="No open events"
            description="Create or open an event in confirmed state. Once the final count is locked, check-in closes."
            action={
              <Link href="/organiser/events" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-orange bg-orange px-3.5 text-[13px] font-medium text-white hover:bg-orange-dark">
                My events <ChevronRight className="size-4" />
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  const stats = eventStats(event, state.checkIns);
  const checkIns = state.checkIns.filter((c) => c.eventId === event.id);
  const checkInByStudent = new Map(checkIns.map((c) => [c.studentId, c]));
  const registered = event.registeredStudentIds
    .map((id) => state.students.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));
  const manualMatches = registered
    .filter((s) => !checkInByStudent.has(s.id))
    .filter((s) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.rollNo.toLowerCase().includes(q);
    })
    .slice(0, 12);

  async function doCheckIn(studentId: string, method: "qr-scan" | "manual", source: string, pass?: string) {
    const student = state!.students.find((s) => s.id === studentId);
    const name = student?.name ?? "Student";
    if (!event.registeredStudentIds.includes(studentId)) {
      setFeedback({ tone: "error", title: "Not registered", detail: `${name} has not registered for this event.` });
      return;
    }
    const existing = checkInByStudent.get(studentId);
    if (existing) {
      setFeedback({ tone: "error", title: "Duplicate scan blocked", detail: `${name} already checked in at ${timeOfDay(existing.at)}.` });
      return;
    }
    const result = await act("checkIn", { eventId: event.id, studentId, meal: null, method, ...(pass ? { pass } : {}) });
    if (!result.ok) {
      setFeedback({ tone: "error", title: "Check-in failed", detail: result.message });
      return;
    }
    setFeedback({ tone: "success", title: "Student checked in", detail: `${name} · ${student?.rollNo ?? ""}. Ask: collect lunch or skip?` });
    setPending({ studentId, name, source });
  }

  function handleScan(raw: string) {
    const parsed = parseQr(raw);
    if (!parsed || parsed.kind !== "checkin" || (!parsed.pass && !parsed.studentId)) {
      setFeedback({ tone: "error", title: "Unrecognised pass", detail: "Scan the student gate pass, not a meal token." });
      return;
    }
    if (!parsed.pass) {
      setFeedback({ tone: "error", title: "Outdated pass", detail: "Ask the student to refresh their app and show the new pass." });
      return;
    }
    if (parsed.eventId && parsed.eventId !== event.id) {
      setFeedback({ tone: "error", title: "Wrong event", detail: "This pass belongs to a different event." });
      return;
    }
    void doCheckIn(parsed.studentId ?? "", "qr-scan", "QR scan", parsed.pass);
  }

  async function recordChoice(choice: "collect" | "skip") {
    if (!pending) return;
    const target = pending;
    setPending(null);
    const result = await act("chooseMeal", { eventId: event.id, studentId: target.studentId, meal: choice });
    if (result.ok) {
      toast(choice === "collect" ? "Meal request recorded" : "Checked in — lunch skipped", choice === "collect" ? "success" : "info", `${target.name} · ${result.message ?? ""}`);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${event.name} · ${event.campus.split(",")[0]}`}
        title="Live check-in"
        description={`Gate desk open. Check-in closes when the organiser locks the final count at ${clock(event.lockDeadline)}.`}
        actions={
          <>
            <EventStatusBadge status={event.status} />
            <Select value={event.id} onChange={(e) => { setSelectedId(e.target.value); setFeedback(null); setPending(null); }} className="h-9 w-auto min-w-[200px]">
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </Select>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Registered" value={stats.registered} hint={`${stats.confirmed} confirmed`} />
        <MetricCard label="Checked in" value={stats.checkedIn} hint={`${stats.pendingCheckIn} still to arrive`} />
        <MetricCard label="Lunch requests" value={stats.lunch} hint={`${stats.skip} skipped`} icon={<CheckCircle2 className="size-4" />} emphasis />
        <MetricCard label="Awaiting choice" value={stats.pendingChoice} hint={`${dateLabel(event.date)} · ${clock(event.collectionTime)} lunch`} />
      </div>

      {pending && (
        <Card className="border-orange/40 bg-orange-tint/30">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div>
              <p className="real-eyebrow">{pending.source} · next question</p>
              <p className="mt-1 text-[14px] font-semibold text-ink">{pending.name}, collect lunch or skip?</p>
              <p className="mt-1 text-[11.5px] text-muted">This records the meal request for the kitchen. It takes one tap.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void recordChoice("collect")}>Collect lunch</Button>
              <Button onClick={() => void recordChoice("skip")} variant="secondary">
                Skip lunch
              </Button>
            </div>
          </div>
        </Card>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-[20px] border px-4 py-3 ${
            feedback.tone === "success" ? "border-positive/30 bg-positive-tint/50" : "border-danger/30 bg-danger-tint/60"
          }`}
        >
          {feedback.tone === "success" ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" />
          ) : (
            <XCircle className="mt-0.5 size-4 shrink-0 text-danger" />
          )}
          <div>
            <p className="text-[12.5px] font-semibold text-ink">{feedback.title}</p>
            {feedback.detail && <p className="mt-0.5 text-[11.5px] text-ink-600">{feedback.detail}</p>}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader eyebrow="Scan" title="Scan a student gate pass" description="Students show the gate pass QR from their home screen. Camera uses the browser; manual entry works everywhere." />
          <div className="px-5 py-4">
            <QrScanner onDetected={handleScan} manualPlaceholder="Paste a gate pass or flexifest://checkin link" manualAction="Check in" />
          </div>
        </Card>

        <Card>
          <CardHeader
            eyebrow="Manual desk"
            title="Check in from the list"
            description="Use this when the camera is blocked. Only students who registered for the event can be checked in."
            action={<Badge tone="neutral">{registered.length} registered</Badge>}
          />
          <div className="border-b border-line px-5 py-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or roll number" className="pl-8" aria-label="Search students" />
            </div>
          </div>
          {manualMatches.length === 0 ? (
            <p className="px-5 py-8 text-center text-[12px] text-muted">
              {registered.length === 0 ? "No students have registered yet." : query ? "No matching student is waiting to check in." : "Everyone registered has already checked in."}
            </p>
          ) : (
            <div className="max-h-[360px] divide-y divide-line overflow-y-auto">
              {manualMatches.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-ink">{s.name}</p>
                    <p className="num text-[10.5px] text-muted">{s.rollNo} · {s.department}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => void doCheckIn(s.id, "manual", "Manual check-in")}>
                    Check in
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title={`${checkIns.length} checked in`} description="Live from the shared database. Student app check-ins appear here within a few seconds." />
        {checkIns.length === 0 ? (
          <p className="px-5 py-8 text-center text-[12px] text-muted">No check-ins yet.</p>
        ) : (
          <div className="divide-y divide-line">
            {checkIns
              .slice()
              .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
              .slice(0, 12)
              .map((c) => {
                const s = state.students.find((x) => x.id === c.studentId);
                return (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                    <div>
                      <p className="text-[12.5px] font-medium text-ink">{s?.name ?? "Student"}</p>
                      <p className="num mt-0.5 text-[10.5px] text-muted">{timeOfDay(c.at)} · {c.method === "qr-scan" ? "QR scan" : c.method === "student-app" ? "Student app" : "Manual"}</p>
                    </div>
                    {c.meal ? (
                      <Badge tone={c.meal === "collect" ? "positive" : "neutral"} dot>
                        {c.meal === "collect" ? "Lunch requested" : "Skipped lunch"}
                      </Badge>
                    ) : (
                      <Badge tone="warn">Awaiting choice</Badge>
                    )}
                  </div>
                );
              })}
          </div>
        )}
      </Card>
    </div>
  );
}
