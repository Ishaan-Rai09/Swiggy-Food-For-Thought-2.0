"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Card, CardHeader, Field, Input, Select, Textarea } from "@/components/real/ui";
import { PageHeader } from "@/components/real/shared";
import { ForecastPanel } from "@/components/real/forecast-panel";
import { useReal } from "@/lib/real/store";
import { buildForecast } from "@/lib/engine";
import { CAMPUSES } from "@/lib/seed";
import { addDaysISO, money } from "@/lib/utils";

const CATEGORIES = ["Hackathon", "Tech Fest", "Cultural Fest", "Workshop", "Seminar", "Sports", "Conference", "Society Meetup"];

function defaultPrepDeadline(date: string, lockDeadline: string) {
  return `${date}T${lockDeadline || "12:00"}`;
}

export default function NewEventPage() {
  const router = useRouter();
  const { state, loading, act, toast } = useReal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const restaurants = state?.restaurants ?? [];
  const defaultDate = addDaysISO(7);
  const [form, setForm] = useState({
    name: "Chitkara Tech Hackathon 2026",
    description: "Annual campus hackathon with lunch for participating students.",
    category: CATEGORIES[0],
    campus: state?.campus || CAMPUSES[0],
    date: defaultDate,
    startTime: "09:00",
    endTime: "18:00",
    checkInTime: "11:00",
    lockDeadline: "12:00",
    prepDeadline: defaultPrepDeadline(defaultDate, "12:00"),
    collectionTime: "13:00",
    collectionLocation: "Student Centre, Block C",
    expectedRegistrations: "100",
    confirmedAttendees: "80",
    guaranteedMeals: "60",
    flexibleCapacity: "20",
    mealName: "Veg Meal Box",
    mealType: "Veg" as "Veg" | "Non-veg" | "Mixed",
    mealPrice: "100",
    reservationFee: "200",
    spendingLimit: "8200",
    restaurantId: restaurants[0]?.id ?? "",
  });
  const [selectedMenu, setSelectedMenu] = useState<string[]>([]);

  const restaurant = useMemo(() => restaurants.find((r) => r.id === form.restaurantId), [restaurants, form.restaurantId]);
  const menu = restaurant?.menu ?? [];
  const set = (key: keyof typeof form, value: string) =>
    setForm((f) => {
      const next = { ...f, [key]: value };
      // Keep the preparation cutoff synced with the reservation deadline unless manually edited.
      if ((key === "date" || key === "lockDeadline") && f.prepDeadline === defaultPrepDeadline(f.date, f.lockDeadline)) {
        next.prepDeadline = defaultPrepDeadline(next.date, next.lockDeadline);
      }
      return next;
    });

  // Live preview of the same deterministic heuristic the server stores. Not a trained ML model.
  const preview = useMemo(
    () =>
      buildForecast({
        registrations: Math.max(1, Number(form.expectedRegistrations) || 1),
        confirmations: Math.max(0, Number(form.confirmedAttendees) || 0),
        category: form.category,
        startTime: form.startTime,
        endTime: form.endTime,
        collectionTime: form.collectionTime,
        comparables: [],
        maxExtraCapacity: restaurant?.maxExtraCapacity ?? 20,
      }),
    [form.expectedRegistrations, form.confirmedAttendees, form.category, form.startTime, form.endTime, form.collectionTime, restaurant?.maxExtraCapacity],
  );

  const maxExposure = (Number(form.guaranteedMeals) || 0) * (Number(form.mealPrice) || 0) + (Number(form.flexibleCapacity) || 0) * (Number(form.mealPrice) || 0) + (Number(form.reservationFee) || 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.restaurantId) {
      setError("Choose a kitchen. Connect Swiggy from the Swiggy Link page and import a restaurant first.");
      return;
    }
    setBusy(true);
    const chosen = menu.filter((m) => selectedMenu.includes(m.name)).map((m) => ({ name: m.name, type: m.type, ...(m.price ? { price: m.price } : {}) }));
    const menuItems =
      chosen.length > 0
        ? chosen
        : menu.length > 0
          ? menu.slice(0, 12).map((m) => ({ name: m.name, type: m.type, ...(m.price ? { price: m.price } : {}) }))
          : [{ name: form.mealName.trim() || "Meal", type: form.mealType === "Non-veg" ? "Non-veg" : "Veg" }];
    const result = await act<{ eventId: string }>("createEvent", {
      ...form,
      expectedRegistrations: Number(form.expectedRegistrations),
      confirmedAttendees: Number(form.confirmedAttendees),
      guaranteedMeals: Number(form.guaranteedMeals),
      flexibleCapacity: Number(form.flexibleCapacity),
      mealPrice: Number(form.mealPrice),
      reservationFee: Number(form.reservationFee),
      spendingLimit: Number(form.spendingLimit),
      menuItems,
    });
    setBusy(false);
    if (result.ok && result.data?.eventId) {
      toast("Booking request created", "success", "Accept it in Event bookings to open student registration.");
      router.push(`/organiser/events/${result.data.eventId}`);
    } else {
      setError(result.message ?? "Could not create the event.");
    }
  }

  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading…</div>;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Create event"
        title="Request a FlexiFest meal booking"
        description="Set the event, request guaranteed meals plus flexible capacity, and confirm the booking. Registration opens only after you accept it in Event bookings."
      />

      {restaurants.length === 0 && (
        <Card className="border-warn/30 bg-warn-tint/40 px-4 py-3.5">
          <p className="text-[12.5px] font-semibold">No kitchen imported yet</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ink-600">
            Connect your Swiggy account on the Swiggy Link page, search for a real restaurant and import its menu. It becomes your kitchen here.
          </p>
        </Card>
      )}

      <form onSubmit={submit} className="space-y-6">
        <Card>
          <CardHeader title="Event details" description="Students at this campus see the event after you accept the booking in Event bookings." />
          <div className="grid grid-cols-1 gap-3.5 px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Event name">
              <Input value={form.name} onChange={(e) => set("name", e.target.value)} required maxLength={120} />
            </Field>
            <Field label="Category">
              <Select value={form.category} onChange={(e) => set("category", e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="College / campus">
              <Select value={form.campus} onChange={(e) => set("campus", e.target.value)}>
                {CAMPUSES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Date">
              <Input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} required />
            </Field>
            <Field label="Check-in opens">
              <Input type="time" value={form.checkInTime} onChange={(e) => set("checkInTime", e.target.value)} />
            </Field>
            <Field label="Reservation deadline" hint="Students can change meal choice until here">
              <Input type="time" value={form.lockDeadline} onChange={(e) => set("lockDeadline", e.target.value)} />
            </Field>
            <Field label="Final preparation cutoff" hint="Kitchen final quantity + offer cutoff">
              <Input type="datetime-local" value={form.prepDeadline} onChange={(e) => setForm((f) => ({ ...f, prepDeadline: e.target.value }))} required />
            </Field>
            <Field label="Event starts">
              <Input type="time" value={form.startTime} onChange={(e) => set("startTime", e.target.value)} />
            </Field>
            <Field label="Event ends">
              <Input type="time" value={form.endTime} onChange={(e) => set("endTime", e.target.value)} />
            </Field>
            <Field label="Meal serving time">
              <Input type="time" value={form.collectionTime} onChange={(e) => set("collectionTime", e.target.value)} />
            </Field>
            <Field label="Meal collection location">
              <Input value={form.collectionLocation} onChange={(e) => set("collectionLocation", e.target.value)} maxLength={140} />
            </Field>
            <div className="sm:col-span-2 lg:col-span-1">
              <Field label="Event description">
                <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={2} maxLength={240} />
              </Field>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Expected attendance and capacity" description="Used for the demand estimate. Guaranteed meals are your minimum commitment; flexible capacity is extra kitchen preparation capacity." />
          <div className="grid grid-cols-1 gap-3.5 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Student registrations">
              <Input type="number" min={1} value={form.expectedRegistrations} onChange={(e) => set("expectedRegistrations", e.target.value)} required />
            </Field>
            <Field label="Confirmed attendees">
              <Input type="number" min={0} value={form.confirmedAttendees} onChange={(e) => set("confirmedAttendees", e.target.value)} required />
            </Field>
            <Field label="Guaranteed meals" hint="Minimum the organiser commits to">
              <Input type="number" min={1} value={form.guaranteedMeals} onChange={(e) => set("guaranteedMeals", e.target.value)} required />
            </Field>
            <Field label="Flexible capacity" hint="Extra slots the kitchen holds, not pre-cooked">
              <Input type="number" min={0} value={form.flexibleCapacity} onChange={(e) => set("flexibleCapacity", e.target.value)} required />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Meal plan, budget and kitchen" description="Import a real Swiggy restaurant menu (including item prices) from the Swiggy Link page, then pick it here." />
          <div className="grid grid-cols-1 gap-3.5 px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Kitchen (from Swiggy)">
              <Select value={form.restaurantId} onChange={(e) => { set("restaurantId", e.target.value); setSelectedMenu([]); }} required>
                <option value="">Choose a kitchen</option>
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.area}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Meal name">
              <Input value={form.mealName} onChange={(e) => set("mealName", e.target.value)} required maxLength={80} />
            </Field>
            <Field label="Meal type">
              <Select value={form.mealType} onChange={(e) => set("mealType", e.target.value)}>
                <option value="Veg">Veg</option>
                <option value="Non-veg">Non-veg</option>
                <option value="Mixed">Mixed</option>
              </Select>
            </Field>
            <Field label="Meal price (₹)">
              <Input type="number" min={1} value={form.mealPrice} onChange={(e) => set("mealPrice", e.target.value)} required />
            </Field>
            <Field label="Reservation fee (₹)" hint="Fee for reserving flexible capacity">
              <Input type="number" min={0} value={form.reservationFee} onChange={(e) => set("reservationFee", e.target.value)} required />
            </Field>
            <Field label="Maximum food budget (₹)" hint={`Max exposure ${money(maxExposure)}`}>
              <Input type="number" min={0} value={form.spendingLimit} onChange={(e) => set("spendingLimit", e.target.value)} required />
            </Field>
            <div className="sm:col-span-2 lg:col-span-3">
              <p className="mb-2 text-[12px] font-semibold text-ink">Menu items</p>
              {menu.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {menu.map((item) => {
                    const on = selectedMenu.includes(item.name);
                    return (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => setSelectedMenu((prev) => (on ? prev.filter((n) => n !== item.name) : [...prev, item.name]))}
                        className={`rounded-full border px-3 py-1.5 text-[11.5px] transition-colors ${
                          on ? "border-orange bg-orange-tint font-medium text-orange-dark" : "border-line bg-paper text-ink-600 hover:border-ink/30"
                        }`}
                      >
                        {item.name} · {item.type}{item.price ? ` · ${money(item.price)}` : ""}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11.5px] leading-relaxed text-muted">
                  This kitchen has not imported a Swiggy menu yet. The event will use “{form.mealName}” as its single menu item. Connect Swiggy in Swiggy Link and import a real restaurant menu.
                </p>
              )}
            </div>
          </div>
          <div className="border-t border-line bg-sand/40 px-5 py-3 text-[11.5px] text-muted">
            Maximum exposure: <span className="num font-medium text-ink">{money(maxExposure)}</span>
            {" · "}Only the server-calculated final event meals and the reservation fee end up on your invoice. Unused flexible capacity can be released to students at a discount; students pay for those separately.
          </div>
        </Card>

        <ForecastPanel forecast={preview} compact />

        {error && (
          <p role="alert" className="rounded-[14px] border border-danger/30 bg-danger-tint px-3.5 py-2.5 text-[12px] leading-relaxed text-danger">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/organiser/events" className="text-[12.5px] font-medium text-ink-600 hover:text-ink">
            Back to events
          </Link>
          <Button type="submit" size="lg" loading={busy} disabled={restaurants.length === 0} icon={<CalendarPlus className="size-4" />}>
            Send booking request <ArrowRight className="size-4" />
          </Button>
        </div>
      </form>
    </div>
  );
}
