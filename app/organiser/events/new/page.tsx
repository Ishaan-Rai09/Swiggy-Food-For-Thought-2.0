"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Card, CardHeader, Field, Input, Select } from "@/components/real/ui";
import { PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import { CAMPUSES } from "@/lib/seed";
import { addDaysISO, money } from "@/lib/utils";

const CATEGORIES = ["Hackathon", "Tech Fest", "Cultural Fest", "Workshop", "Seminar", "Sports", "Conference", "Society Meetup"];

export default function NewEventPage() {
  const router = useRouter();
  const { state, loading, act, toast } = useReal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const restaurants = state?.restaurants ?? [];
  const [form, setForm] = useState({
    name: "Chitkara Tech Hackathon 2026",
    category: CATEGORIES[0],
    campus: state?.campus || CAMPUSES[0],
    date: addDaysISO(7),
    startTime: "09:00",
    endTime: "18:00",
    checkInTime: "11:00",
    lockDeadline: "12:00",
    collectionTime: "13:00",
    expectedRegistrations: "100",
    confirmedAttendees: "80",
    guaranteedMeals: "60",
    flexibleCapacity: "20",
    mealName: "Veg Meal Box",
    mealType: "Veg" as "Veg" | "Non-veg" | "Mixed",
    mealPrice: "100",
    reservationFee: "200",
    restaurantId: restaurants[0]?.id ?? "",
  });
  const [selectedMenu, setSelectedMenu] = useState<string[]>([]);

  const restaurant = useMemo(() => restaurants.find((r) => r.id === form.restaurantId), [restaurants, form.restaurantId]);
  const menu = restaurant?.menu ?? [];
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.restaurantId) {
      setError("Choose a partner kitchen. A Swiggy partner must create a kitchen profile first.");
      return;
    }
    setBusy(true);
    const chosen = menu.filter((m) => selectedMenu.includes(m.name)).map((m) => ({ name: m.name, type: m.type }));
    const menuItems =
      chosen.length > 0
        ? chosen
        : menu.length > 0
          ? menu.slice(0, 12).map((m) => ({ name: m.name, type: m.type }))
          : [{ name: form.mealName.trim() || "Meal", type: form.mealType === "Non-veg" ? "Non-veg" : "Veg" }];
    const result = await act<{ eventId: string }>("createEvent", {
      ...form,
      expectedRegistrations: Number(form.expectedRegistrations),
      confirmedAttendees: Number(form.confirmedAttendees),
      guaranteedMeals: Number(form.guaranteedMeals),
      flexibleCapacity: Number(form.flexibleCapacity),
      mealPrice: Number(form.mealPrice),
      reservationFee: Number(form.reservationFee),
      menuItems,
    });
    setBusy(false);
    if (result.ok && result.data?.eventId) {
      toast("Event created", "success", "Students at your campus can now register.");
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
        title="Book a FlexiFest meal plan"
        description="Set the event, the meal plan and the partner kitchen. The forecast is a heuristic planning guide, not a trained ML model."
      />

      {restaurants.length === 0 && (
        <Card className="border-warn/30 bg-warn-tint/40 px-4 py-3.5">
          <p className="text-[12.5px] font-semibold">No partner kitchen exists yet</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ink-600">
            Sign in as a Swiggy partner (the first partner account needs no invite code), create the kitchen profile, then come back here.
          </p>
        </Card>
      )}

      <form onSubmit={submit} className="space-y-6">
        <Card>
          <CardHeader title="Event details" description="Students at this campus see the event and can confirm attendance." />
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
            <Field label="Campus">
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
            <Field label="Lock deadline">
              <Input type="time" value={form.lockDeadline} onChange={(e) => set("lockDeadline", e.target.value)} />
            </Field>
            <Field label="Event starts">
              <Input type="time" value={form.startTime} onChange={(e) => set("startTime", e.target.value)} />
            </Field>
            <Field label="Event ends">
              <Input type="time" value={form.endTime} onChange={(e) => set("endTime", e.target.value)} />
            </Field>
            <Field label="Meal collection">
              <Input type="time" value={form.collectionTime} onChange={(e) => set("collectionTime", e.target.value)} />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Expected attendance" description="Used by the heuristic forecast and the quantity limits." />
          <div className="grid grid-cols-1 gap-3.5 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Expected registrations">
              <Input type="number" min={1} value={form.expectedRegistrations} onChange={(e) => set("expectedRegistrations", e.target.value)} required />
            </Field>
            <Field label="Confirmed attendees">
              <Input type="number" min={0} value={form.confirmedAttendees} onChange={(e) => set("confirmedAttendees", e.target.value)} required />
            </Field>
            <Field label="Guaranteed meals" hint="Base quantity you commit to">
              <Input type="number" min={1} value={form.guaranteedMeals} onChange={(e) => set("guaranteedMeals", e.target.value)} required />
            </Field>
            <Field label="Flexible capacity" hint="Extra kitchen slots you can use">
              <Input type="number" min={0} value={form.flexibleCapacity} onChange={(e) => set("flexibleCapacity", e.target.value)} required />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Meal plan and partner kitchen" description="The partner kitchen can import its live Swiggy menu before you book." />
          <div className="grid grid-cols-1 gap-3.5 px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Partner kitchen">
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
            <Field label="Price per meal (₹)">
              <Input type="number" min={1} value={form.mealPrice} onChange={(e) => set("mealPrice", e.target.value)} required />
            </Field>
            <Field label="Reservation fee (₹)" hint="Fee for reserving flexible capacity">
              <Input type="number" min={0} value={form.reservationFee} onChange={(e) => set("reservationFee", e.target.value)} required />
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
                        {item.name} · {item.type}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11.5px] leading-relaxed text-muted">
                  This kitchen has not imported a Swiggy menu yet. The event will use “{form.mealName}” as its single menu item. The partner can connect Swiggy in their workspace.
                </p>
              )}
            </div>
          </div>
          <div className="border-t border-line bg-sand/40 px-5 py-3 text-[11.5px] text-muted">
            Estimated fixed exposure: <span className="num font-medium text-ink">{money((Number(form.mealPrice) || 0) * ((Number(form.guaranteedMeals) || 0) + (Number(form.flexibleCapacity) || 0)))}</span>
            {" · "}You only lock and pay the final count after check-ins.
          </div>
        </Card>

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
            Confirm booking <ArrowRight className="size-4" />
          </Button>
        </div>
      </form>
    </div>
  );
}
