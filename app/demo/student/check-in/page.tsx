"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  QrCode,
  ScanLine,
  Ticket,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { Badge, Button, Card, CardHeader } from "@/components/ui";
import { QrPlate } from "@/components/shared";
import { QrScanner } from "@/components/qr-scanner";
import { checkInPayload, mealPayload, parseQr } from "@/lib/qr";
import { DEMO_EVENT_ID } from "@/lib/seed";
import { useApp, useCurrentStudent } from "@/lib/store";
import { clock } from "@/lib/utils";

export default function StudentCheckInPage() {
  const { state, checkInStudent, chooseMeal, toast } = useApp();
  const student = useCurrentStudent();
  const event = state.events.find((e) => e.id === DEMO_EVENT_ID) ?? state.events[0];
  const restaurant = state.restaurants.find((r) => r.id === event.restaurantId);
  const checkIn = state.checkIns.find((c) => c.eventId === event.id && c.studentId === student.id);
  const ticket = state.tickets.find((t) => t.eventId === event.id && t.studentId === student.id && t.source === "event");
  const [origin, setOrigin] = useState("");
  const [detectedEventId, setDetectedEventId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isLocked = event.status === "locked" || event.status === "completed";
  const isConfirmed = event.confirmedStudentIds.includes(student.id);

  useEffect(() => {
    setOrigin(window.location.origin);
    const params = new URLSearchParams(window.location.search);
    const fromQr = params.get("event");
    if (fromQr) setDetectedEventId(fromQr);
  }, []);

  function handleScan(raw: string) {
    setError(null);
    const parsed = parseQr(raw);
    if (!parsed) {
      setError("That QR code is not a FlexiFest pass. Scan the event QR shown at the gate desk.");
      return;
    }
    if (parsed.kind === "meal") {
      setError("That is a meal pickup token. Show it at the collection counter instead.");
      return;
    }
    if (parsed.studentId && parsed.studentId !== student.id) {
      setError("This is another student's check-in pass. Use your own pass from this screen.");
      return;
    }
    if (parsed.eventId) {
      const found = state.events.find((e) => e.id === parsed.eventId);
      if (!found) {
        setError("This event QR does not match any booking.");
        return;
      }
      setDetectedEventId(found.id);
      return;
    }
    setError("This QR code is missing the event reference.");
  }

  function confirmCheckIn() {
    if (!detectedEventId) return;
    if (detectedEventId !== event.id) {
      setError("This demo currently accepts check-ins only for the live Chitkara Tech Hackathon 2026 event.");
      return;
    }
    if (isLocked) {
      setError("The final meal count is already locked. Late check-ins cannot change the kitchen order.");
      return;
    }
    if (!isConfirmed) {
      setError("You are not on the confirmed attendance list for this event. Contact the organiser.");
      return;
    }
    const ok = checkInStudent(event.id, student.id, null, "student-app");
    if (!ok) {
      setError("You are already checked in.");
      return;
    }
    setDetectedEventId(null);
    toast("You're checked in!", "success", "Now tell the kitchen: collect lunch or skip?");
  }

  return (
    <div className="mx-auto max-w-[620px] space-y-4">
      <div>
        <p className="label-xs">{event.name}</p>
        <h1 className="mt-1.5 font-display text-[22px] font-semibold leading-tight sm:text-[26px]">Check in</h1>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
          {student.name} · <span className="num">{student.rollNo}</span> · {student.campus.split(",")[0]}
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-tint px-3.5 py-3" role="alert">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" />
          <div className="flex-1">
            <p className="text-[12px] font-semibold text-danger">Check-in failed</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-600">{error}</p>
          </div>
          <button onClick={() => setError(null)} className="text-[11px] font-medium text-danger/80">Dismiss</button>
        </div>
      )}

      {/* checked in with meal chosen */}
      {checkIn?.meal === "collect" && ticket && (
        <Card className="overflow-hidden border-positive/30">
          <div className="flex items-center gap-2 border-b border-line bg-positive-tint px-4 py-3">
            <CheckCircle2 className="size-4 text-positive" />
            <p className="text-[12.5px] font-semibold text-positive">You&apos;re checked in · lunch confirmed</p>
          </div>
          <div className="px-4 py-4">
            <p className="text-[12px] leading-relaxed text-ink-600">
              Your meal is reserved. Show this token at the collection counter.
            </p>
            <div className="mt-3 flex items-center gap-4 rounded-[10px] border border-line bg-sand/50 p-3.5">
              <QrPlate value={mealPayload(ticket.token)} size={104} />
              <div className="min-w-0">
                <p className="label-xs">Pickup token</p>
                <p className="num mt-1 text-[26px] font-medium leading-none tracking-tight">{ticket.token}</p>
                <p className="mt-2 flex items-center gap-1 text-[11px] text-muted">
                  <UtensilsCrossed className="size-3" /> {event.mealName}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                  <MapPin className="size-3" /> {restaurant?.name}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                  <Clock className="size-3" /> Collect at {clock(event.collectionTime)}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Badge tone={ticket.status === "redeemed" ? "neutral" : "positive"} dot>
                {ticket.status === "redeemed" ? "Already collected" : "Token valid"}
              </Badge>
              <Link href={`/demo/student/ticket/${ticket.id}`}>
                <Button size="sm" variant="dark" icon={<Ticket className="size-3.5" />}>View meal ticket</Button>
              </Link>
            </div>
          </div>
        </Card>
      )}

      {checkIn?.meal === "skip" && (
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line bg-sand px-4 py-3">
            <CheckCircle2 className="size-4 text-positive" />
            <p className="text-[12.5px] font-semibold">You&apos;re checked in · skipping lunch</p>
          </div>
          <div className="px-4 py-4">
            <p className="text-[12px] leading-relaxed text-muted">
              No meal was counted for you. If you get hungry later, the kitchen may release discounted surplus meals
              after the final count lock.
            </p>
            <Link href="/demo/student/offers" className="mt-3 block">
              <Button variant="secondary" className="w-full" icon={<ArrowRight className="size-4" />}>
                Browse discounted campus meals
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {/* checked in, awaiting meal choice */}
      {checkIn && !checkIn.meal && (
        <Card className="overflow-hidden border-orange/35">
          <div className="px-4 pb-2 pt-5 text-center">
            <span className="mx-auto mb-2 grid size-11 place-items-center rounded-full bg-positive-tint text-positive">
              <CheckCircle2 className="size-5" />
            </span>
            <h2 className="font-display text-[20px] font-semibold">You&apos;re checked in!</h2>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">
              Will you collect lunch at {clock(event.collectionTime)}? This tells the kitchen exactly how many meals
              to prepare.
            </p>
          </div>
          <div className="grid gap-2.5 px-4 py-4">
            <button
              onClick={() => {
                chooseMeal(event.id, student.id, "collect");
                toast("Meal request recorded", "success", "Your pickup token is ready.");
              }}
              className="flex items-center justify-between rounded-[10px] border border-orange/45 bg-orange-tint/60 px-4 py-4 text-left transition-colors hover:border-orange"
            >
              <span>
                <span className="block font-display text-[15px] font-semibold text-ink">I&apos;ll collect lunch</span>
                <span className="mt-0.5 block text-[11px] text-ink-600">
                  {event.mealName} · {restaurant?.name} · {clock(event.collectionTime)}
                </span>
              </span>
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-orange text-white">
                <UtensilsCrossed className="size-4" />
              </span>
            </button>
            <button
              onClick={() => {
                chooseMeal(event.id, student.id, "skip");
                toast("Checked in — lunch skipped", "info", "No meal is counted for you.");
              }}
              className="flex items-center justify-between rounded-[10px] border border-line bg-paper px-4 py-4 text-left transition-colors hover:border-ink/30"
            >
              <span>
                <span className="block font-display text-[15px] font-semibold text-ink">Skip lunch</span>
                <span className="mt-0.5 block text-[11px] text-muted">I&apos;ll arrange my own food today</span>
              </span>
              <XCircle className="size-5 shrink-0 text-muted" />
            </button>
          </div>
          <p className="border-t border-line px-4 py-2.5 text-center text-[10.5px] text-muted">
            Only &quot;collect lunch&quot; adds you to the meal count. The organiser sees it live.
          </p>
        </Card>
      )}

      {/* not checked in */}
      {!checkIn && (
        <>
          {isLocked && (
            <div className="flex items-start gap-2 rounded-[10px] border border-warn/30 bg-warn-tint px-3.5 py-3">
              <Clock className="mt-0.5 size-4 shrink-0 text-warn" />
              <p className="text-[11.5px] leading-relaxed text-ink-600">
                The final meal count for this event is already locked with the kitchen. Check-in is closed. Look for
                discounted surplus meals in the marketplace instead.
              </p>
            </div>
          )}

          {detectedEventId && !isLocked && (
            <Card className="border-orange/40">
              <div className="flex items-start gap-3 px-4 py-3.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-orange-tint text-orange-dark">
                  <ScanLine className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold">Event QR detected</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                    {event.name} · check-in opens {clock(event.checkInTime)} · lunch at {clock(event.collectionTime)}
                  </p>
                </div>
              </div>
              <div className="flex gap-2 border-t border-line px-4 py-3">
                <Button variant="secondary" className="flex-1" onClick={() => setDetectedEventId(null)}>
                  Cancel
                </Button>
                <Button className="flex-1" onClick={confirmCheckIn}>
                  Confirm check-in
                </Button>
              </div>
            </Card>
          )}

          <Card>
            <CardHeader
              eyebrow="Your gate pass"
              title="Show this QR at the check-in desk"
              description="Gate staff scan it, you choose lunch or skip, and the kitchen count updates."
            />
            <div className="flex flex-col items-center gap-3 px-4 py-5">
              <QrPlate value={checkInPayload(event.id, student.id)} size={168} label={`${student.name} · ${student.rollNo}`} />
              <div className="flex items-center gap-1.5 text-[10.5px] text-muted">
                <QrCode className="size-3" /> One pass per student · duplicate scans are blocked
              </div>
            </div>
          </Card>

          {!isLocked && (
            <Card>
              <CardHeader
                eyebrow="Or scan instead"
                title="Scan the event QR"
                description="Point your camera at the QR shown by the organiser at the gate desk."
              />
              <div className="px-4 py-4">
                <QrScanner
                  onDetected={handleScan}
                  manualPlaceholder="Paste event check-in link or QR payload"
                  manualAction="Open"
                  hint="Camera scanning works on HTTPS or localhost. The manual box accepts flexifest://checkin?event=evt-hackathon-2026."
                />
                {origin && (
                  <button
                    onClick={() => handleScan(`${origin}/student/check-in?event=${event.id}`)}
                    className="mt-3 w-full rounded-lg border border-dashed border-line-strong px-3 py-2.5 text-[11.5px] font-medium text-ink-600 transition-colors hover:border-orange hover:text-orange-dark"
                  >
                    Demo fallback: simulate scanning the event QR
                  </button>
                )}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
