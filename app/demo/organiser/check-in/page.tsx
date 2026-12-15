"use client";

import { AlertCircle, CheckCircle2, QrCode, ScanLine, Search, UserCheck, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, CardHeader, Dialog, EmptyState, Input, Progress, Tabs } from "@/components/ui";
import { MetricCard, PageHeader, QrPlate, TokenBadge } from "@/components/shared";
import { QrScanner } from "@/components/qr-scanner";
import { eventStats } from "@/lib/engine";
import { parseQr } from "@/lib/qr";
import { DEMO_EVENT_ID } from "@/lib/seed";
import { useApp } from "@/lib/store";
import { pct, timeOfDay } from "@/lib/utils";

type Feedback = { tone: "success" | "error"; title: string; detail: string };
type TabKey = "all" | "checked" | "lunch" | "skip" | "pending";

export default function LiveCheckInPage() {
  const { state, checkInStudent, chooseMeal, simulateCheckIns, toast } = useApp();
  const event = state.events.find((e) => e.id === DEMO_EVENT_ID) ?? state.events[0];
  const stats = eventStats(event, state.checkIns);
  const [origin, setOrigin] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pendingChoice, setPendingChoice] = useState<{ studentId: string; name: string; source: string } | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualQuery, setManualQuery] = useState("");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<TabKey>("all");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const checkInByStudent = useMemo(() => {
    const map = new Map<string, (typeof state.checkIns)[number]>();
    state.checkIns.filter((c) => c.eventId === event.id).forEach((c) => map.set(c.studentId, c));
    return map;
  }, [state.checkIns, event.id]);

  const ticketByStudent = useMemo(() => {
    const map = new Map<string, (typeof state.tickets)[number]>();
    state.tickets.filter((t) => t.eventId === event.id && t.source === "event").forEach((t) => map.set(t.studentId, t));
    return map;
  }, [state.tickets, event.id]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return event.registeredStudentIds
      .map((id) => state.students.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .map((student) => {
        const checkIn = checkInByStudent.get(student.id);
        const ticket = ticketByStudent.get(student.id);
        const confirmed = event.confirmedStudentIds.includes(student.id);
        return { student, checkIn, ticket, confirmed };
      })
      .filter((row) => {
        if (q) {
          const hit =
            row.student.name.toLowerCase().includes(q) ||
            row.student.rollNo.toLowerCase().includes(q) ||
            row.student.department.toLowerCase().includes(q);
          if (!hit) return false;
        }
        if (tab === "all") return true;
        if (tab === "checked") return Boolean(row.checkIn);
        if (tab === "lunch") return row.checkIn?.meal === "collect";
        if (tab === "skip") return row.checkIn?.meal === "skip";
        if (tab === "pending") return row.confirmed && !row.checkIn;
        return true;
      });
  }, [event, state.students, checkInByStudent, ticketByStudent, query, tab]);

  function handleScan(raw: string) {
    const parsed = parseQr(raw);
    if (!parsed || parsed.kind !== "checkin" || !parsed.studentId) {
      setFeedback({
        tone: "error",
        title: "Unrecognised QR code",
        detail: parsed?.kind === "meal" ? "This is a meal token. Use it at the pickup screen." : "Use a FlexiFest student check-in pass.",
      });
      return;
    }
    if (parsed.eventId && parsed.eventId !== event.id) {
      setFeedback({ tone: "error", title: "Wrong event", detail: "This pass belongs to a different event booking." });
      return;
    }
    const student = state.students.find((s) => s.id === parsed.studentId);
    if (!student) {
      setFeedback({ tone: "error", title: "Student not found", detail: "This pass is not in the registered list." });
      return;
    }
    const existing = checkInByStudent.get(student.id);
    if (existing) {
      setFeedback({
        tone: "error",
        title: "Duplicate scan blocked",
        detail: `${student.name} already checked in at ${timeOfDay(existing.at)}.`,
      });
      return;
    }
    if (!event.confirmedStudentIds.includes(student.id)) {
      setFeedback({
        tone: "error",
        title: "Attendance not confirmed",
        detail: `${student.name} registered but never confirmed attendance. Use manual check-in only after verifying.`,
      });
      return;
    }
    checkInStudent(event.id, student.id, null, "qr-scan");
    setFeedback({
      tone: "success",
      title: "Student checked in successfully",
      detail: `${student.name} · ${student.rollNo}. Ask them: collect lunch or skip?`,
    });
    setPendingChoice({ studentId: student.id, name: student.name, source: "QR scan" });
  }

  function manualCheckIn(studentId: string, source = "Manual check-in") {
    const student = state.students.find((s) => s.id === studentId);
    if (!student) return;
    const existing = checkInByStudent.get(studentId);
    if (existing) {
      setFeedback({ tone: "error", title: "Already checked in", detail: `${student.name} checked in at ${timeOfDay(existing.at)}.` });
      return;
    }
    checkInStudent(event.id, studentId, null, "manual");
    setManualOpen(false);
    setFeedback({ tone: "success", title: "Manual check-in recorded", detail: `${student.name} · ${student.rollNo}` });
    setPendingChoice({ studentId, name: student.name, source });
  }

  function recordChoice(choice: "collect" | "skip") {
    if (!pendingChoice) return;
    chooseMeal(event.id, pendingChoice.studentId, choice);
    toast(
      choice === "collect" ? "Meal request recorded" : "Checked in — lunch skipped",
      choice === "collect" ? "success" : "info",
      choice === "collect" ? `${pendingChoice.name} will collect lunch.` : `${pendingChoice.name} is not requesting food.`,
    );
    setPendingChoice(null);
  }

  const manualMatches = event.registeredStudentIds
    .map((id) => state.students.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
    .filter((s) => {
      if (checkInByStudent.has(s.id)) return false;
      const q = manualQuery.trim().toLowerCase();
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.rollNo.toLowerCase().includes(q);
    })
    .slice(0, 8);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${event.name} · ${event.campus.split(",")[0]}`}
        title="Live check-in"
        description={`Gate desk is open. Students scan, choose lunch or skip, and every counter updates instantly.`}
        actions={
          <>
            <Button variant="secondary" icon={<UserCheck className="size-4" />} onClick={() => setManualOpen(true)}>
              Manual check-in
            </Button>
            <Button icon={<ScanLine className="size-4" />} onClick={simulateCheckIns}>
              Simulate gate check-ins
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <MetricCard label="Registrations" value={stats.registered} hint="event cap" />
        <MetricCard label="Confirmed attendees" value={stats.confirmed} hint={`${pct(stats.confirmed, stats.registered)}% of registrations`} />
        <MetricCard label="Checked in" value={stats.checkedIn} hint={`${stats.pendingCheckIn} pending`} icon={<UserCheck className="size-4" />} />
        <MetricCard label="Requesting lunch" value={stats.lunch} hint={`${stats.pendingChoice} awaiting choice`} emphasis icon={<CheckCircle2 className="size-4" />} />
        <MetricCard label="Skipping lunch" value={stats.skip} hint="no meal needed" />
        <MetricCard label="Pending check-ins" value={stats.pendingCheckIn} hint="confirmed, not yet at gate" />
      </div>

      <Card>
        <div className="space-y-2 px-5 py-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11.5px]">
            <span className="text-muted">
              Meal requests against committed capacity ({event.guaranteedMeals} guaranteed + {event.flexibleCapacity} flexible)
            </span>
            <span className="num font-medium">
              {stats.lunch} / {event.guaranteedMeals + event.flexibleCapacity}
            </span>
          </div>
          <Progress value={pct(stats.lunch, event.guaranteedMeals + event.flexibleCapacity)} height={8} />
          <div className="flex flex-wrap justify-between gap-2 text-[10.5px] text-muted">
            <span>
              Guarantee {event.guaranteedMeals} ·{" "}
              {stats.lunch > event.guaranteedMeals
                ? `${stats.lunch - event.guaranteedMeals} extra meals needed from flexible capacity`
                : `${event.guaranteedMeals - stats.lunch} below guarantee`}
            </span>
            <span>Unused capacity {Math.max(0, event.guaranteedMeals + event.flexibleCapacity - stats.lunch)}</span>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.65fr_1fr]">
        <Card className="min-w-0">
          <CardHeader
            title="Student roster"
            description="Search or filter the 100 registrations. Counters and statuses change live."
            action={<Badge tone="neutral">{rows.length} shown</Badge>}
          />
          <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
            <Tabs
              tabs={[
                { value: "all", label: "All", count: stats.registered },
                { value: "checked", label: "Checked in", count: stats.checkedIn },
                { value: "lunch", label: "Lunch", count: stats.lunch },
                { value: "skip", label: "Skip", count: stats.skip },
                { value: "pending", label: "Pending", count: stats.pendingCheckIn },
              ]}
              value={tab}
              onChange={(v) => setTab(v as TabKey)}
              className="border-none"
            />
            <div className="relative w-full lg:w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, ID or branch"
                className="h-9 pl-8 text-[12.5px]"
                aria-label="Search students"
              />
            </div>
          </div>

          <div className="max-h-[560px] overflow-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead className="sticky top-0 z-10 bg-sand/95 backdrop-blur-0">
                <tr className="border-b border-line text-[10px] uppercase tracking-[0.08em] text-muted">
                  <th className="px-4 py-2.5 font-semibold">Student</th>
                  <th className="px-4 py-2.5 font-semibold">Attendance</th>
                  <th className="px-4 py-2.5 font-semibold">Meal preference</th>
                  <th className="px-4 py-2.5 font-semibold">Check-in time</th>
                  <th className="px-4 py-2.5 font-semibold">Redemption</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ student, checkIn, ticket, confirmed }) => (
                  <tr key={student.id} className="hover:bg-sand/40">
                    <td className="px-4 py-2.5">
                      <p className="text-[12px] font-semibold text-ink">{student.name}</p>
                      <p className="num text-[10px] text-muted">
                        {student.rollNo} · {student.department}
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      {checkIn ? (
                        <Badge tone="positive" dot>Checked in</Badge>
                      ) : confirmed ? (
                        <Badge tone="outline">Awaiting gate</Badge>
                      ) : (
                        <Badge tone="neutral">Not confirmed</Badge>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {checkIn?.meal === "collect" ? (
                        <Badge tone="orange">Collect lunch</Badge>
                      ) : checkIn?.meal === "skip" ? (
                        <Badge tone="neutral">Skip lunch</Badge>
                      ) : checkIn ? (
                        <Badge tone="warn" dot>Pending choice</Badge>
                      ) : (
                        <span className="text-[11px] text-muted">—</span>
                      )}
                    </td>
                    <td className="num px-4 py-2.5 text-[11px] text-ink-600">{checkIn ? timeOfDay(checkIn.at) : "—"}</td>
                    <td className="px-4 py-2.5">
                      {ticket ? <TokenBadge status={ticket.status} /> : <span className="text-[11px] text-muted">No ticket</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {!checkIn && confirmed ? (
                        <Button size="sm" variant="secondary" onClick={() => manualCheckIn(student.id)}>
                          Check in
                        </Button>
                      ) : checkIn && !checkIn.meal ? (
                        <Button size="sm" variant="secondary" onClick={() => setPendingChoice({ studentId: student.id, name: student.name, source: "Meal choice" })}>
                          Choose meal
                        </Button>
                      ) : (
                        <span className="text-[10.5px] text-muted">{ticket ? ticket.token : "—"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <EmptyState
                icon={<Search className="size-4" />}
                title="No students match"
                description="Clear the search or choose another tab."
                action={
                  <Button size="sm" variant="secondary" onClick={() => { setQuery(""); setTab("all"); }}>
                    Reset filters
                  </Button>
                }
              />
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              eyebrow="Gate desk"
              title="QR check-in"
              description="Scan a student pass, or let students scan the event QR."
            />
            <div className="space-y-4 px-4 py-4">
              {feedback && (
                <div
                  className={`flex items-start gap-2 rounded-[8px] border px-3 py-2.5 ${
                    feedback.tone === "success"
                      ? "border-positive/30 bg-positive-tint"
                      : "border-danger/30 bg-danger-tint"
                  }`}
                  role="status"
                >
                  {feedback.tone === "success" ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" />
                  ) : (
                    <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" />
                  )}
                  <div>
                    <p className={`text-[12px] font-semibold ${feedback.tone === "success" ? "text-positive" : "text-danger"}`}>
                      {feedback.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink-600">{feedback.detail}</p>
                  </div>
                </div>
              )}

              <QrScanner
                onDetected={handleScan}
                manualPlaceholder="Paste student pass payload"
                manualAction="Check in"
                hint="Try the payload flexifest://checkin?event=evt-hackathon-2026&student=stu-003, or open a student pass QR and hold it to the camera."
              />

              <div className="flex flex-col items-center gap-2 rounded-[8px] border border-line bg-sand/50 px-3 py-3.5">
                <p className="label-xs">Students scan this at the gate</p>
                {origin ? (
                  <QrPlate value={`${origin}/student/check-in?event=${event.id}`} size={120} label="Event check-in QR" />
                ) : (
                  <div className="size-[144px] animate-pulse rounded-[10px] border border-line bg-paper" />
                )}
                <p className="text-center text-[10.5px] leading-relaxed text-muted">
                  Opens the student check-in screen. Predefined route fallback:{" "}
                  <span className="num">/student/check-in</span>
                </p>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Gate summary" />
            <div className="space-y-2 px-4 py-3.5 text-[11.5px]">
              <div className="flex items-center justify-between">
                <span className="text-muted">Check-in rate</span>
                <span className="num font-medium">{pct(stats.checkedIn, stats.confirmed)}% of confirmations</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Lunch uptake</span>
                <span className="num font-medium">{pct(stats.lunch, stats.checkedIn || 1)}% of checked-in</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Last check-in</span>
                <span className="num font-medium">
                  {(() => {
                    const times = state.checkIns.filter((c) => c.eventId === event.id).map((c) => new Date(c.at).getTime());
                    return times.length ? timeOfDay(new Date(Math.max(...times)).toISOString()) : "—";
                  })()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Meal tickets issued</span>
                <span className="num font-medium">{state.tickets.filter((t) => t.eventId === event.id && t.source === "event").length}</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 border-t border-line px-4 py-2.5 text-[10.5px] text-muted">
              <QrCode className="size-3" /> Duplicate scans are blocked automatically by student record.
            </div>
          </Card>
        </div>
      </div>

      {/* meal choice dialog */}
      <Dialog
        open={Boolean(pendingChoice)}
        onClose={() => setPendingChoice(null)}
        title={`${pendingChoice?.name ?? "Student"} checked in`}
        description="Ask the student and record their choice. Only lunch requests increase the meal count."
        size="sm"
      >
        <div className="grid gap-2.5">
          <button
            onClick={() => recordChoice("collect")}
            className="flex items-center justify-between rounded-[10px] border border-orange/40 bg-orange-tint/50 px-4 py-3.5 text-left transition-colors hover:border-orange"
          >
            <span>
              <span className="block font-display text-[14px] font-semibold text-ink">I&apos;ll collect lunch</span>
              <span className="block text-[11px] text-muted">Adds 1 to meal requests and issues a pickup token</span>
            </span>
            <UtensilsIcon />
          </button>
          <button
            onClick={() => recordChoice("skip")}
            className="flex items-center justify-between rounded-[10px] border border-line bg-paper px-4 py-3.5 text-left transition-colors hover:border-ink/30"
          >
            <span>
              <span className="block font-display text-[14px] font-semibold text-ink">Skip lunch</span>
              <span className="block text-[11px] text-muted">Marks attendance only, no meal is counted</span>
            </span>
            <XCircle className="size-5 text-muted" />
          </button>
        </div>
      </Dialog>

      {/* manual lookup dialog */}
      <Dialog
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Manual check-in"
        description="For students without a working phone or QR pass."
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              autoFocus
              value={manualQuery}
              onChange={(e) => setManualQuery(e.target.value)}
              placeholder="Search by name or student ID"
              className="pl-8"
            />
          </div>
          <div className="max-h-[300px] divide-y divide-line overflow-y-auto rounded-[8px] border border-line">
            {manualMatches.map((student) => (
              <button
                key={student.id}
                onClick={() => manualCheckIn(student.id)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-sand/60"
              >
                <span>
                  <span className="block text-[12px] font-medium">{student.name}</span>
                  <span className="num block text-[10px] text-muted">
                    {student.rollNo} · {student.department}
                  </span>
                </span>
                {event.confirmedStudentIds.includes(student.id) ? (
                  <Badge tone="positive">Confirmed</Badge>
                ) : (
                  <Badge tone="outline">Not confirmed</Badge>
                )}
              </button>
            ))}
            {manualMatches.length === 0 && (
              <p className="px-3 py-6 text-center text-[11.5px] text-muted">
                No pending students match this search.
              </p>
            )}
          </div>
          <p className="text-[10.5px] leading-relaxed text-muted">
            Manual check-in uses the same validation as a QR scan: one check-in per student and a meal choice is
            required before the ticket is issued.
          </p>
        </div>
      </Dialog>
    </div>
  );
}

function UtensilsIcon() {
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-full border border-orange/30 bg-paper text-orange-dark">
      <CheckCircle2 className="size-4" />
    </span>
  );
}
