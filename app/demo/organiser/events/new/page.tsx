"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChefHat,
  Info,
  MapPin,
  Sparkles,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, Field, Input, Select, Textarea } from "@/components/ui";
import { DataRow, PageHeader } from "@/components/shared";
import { FinancePanel } from "@/components/finance-panel";
import { ForecastPanel } from "@/components/forecast-panel";
import { buildForecast, computeFinance } from "@/lib/engine";
import { useApp } from "@/lib/store";
import type { FestEvent } from "@/lib/types";
import { clamp, clock, dateLabel, money, todayISO } from "@/lib/utils";

const CATEGORIES = ["Hackathon", "Tech Fest", "Cultural Fest", "Workshop", "Seminar", "Sports", "Conference", "Society Meetup"];

const RESTAURANT_MENUS: Record<string, { name: string; type: "Veg" | "Non-veg" }[]> = {
  "rest-campus-kitchen": [
    { name: "Rajma Chawal", type: "Veg" },
    { name: "Paneer Butter Masala", type: "Veg" },
    { name: "Tawa Roti (3 pcs)", type: "Veg" },
    { name: "Garden Salad", type: "Veg" },
    { name: "Gulab Jamun", type: "Veg" },
  ],
  "rest-punjab-rasoi": [
    { name: "Paneer Tikka Wrap", type: "Veg" },
    { name: "Masala Fries", type: "Veg" },
    { name: "Mint Chutney", type: "Veg" },
    { name: "Sweet Lassi", type: "Veg" },
  ],
  "rest-chai-unit": [
    { name: "Chole Bhature (2 pcs)", type: "Veg" },
    { name: "Onion & Pickle", type: "Veg" },
    { name: "Masala Chai", type: "Veg" },
  ],
};

const schema = z
  .object({
    name: z.string().min(4, "Use a clear event name"),
    category: z.string().min(1, "Choose a category"),
    campus: z.string().min(1),
    date: z.string().min(1, "Pick a date"),
    startTime: z.string().min(1),
    endTime: z.string().min(1),
    expectedRegistrations: z.number().min(10, "At least 10 expected registrations").max(5000, "Keep it under 5000"),
    confirmedAttendees: z.number().min(0),
    mealName: z.string().min(2, "Name the meal"),
    mealType: z.enum(["Veg", "Non-veg", "Mixed"]),
    guaranteedMeals: z.number().min(1, "Guarantee at least one meal"),
    flexibleCapacity: z.number().min(0),
    mealPrice: z.number().min(10, "Minimum ₹10 per meal"),
    spendingLimit: z.number().min(1000, "Set a limit of at least ₹1,000"),
    collectionTime: z.string().min(1),
    restaurantId: z.string().min(1, "Choose a restaurant partner"),
    lockDeadline: z.string().min(1),
  })
  .superRefine((values, ctx) => {
    if (values.confirmedAttendees > values.expectedRegistrations) {
      ctx.addIssue({ code: "custom", path: ["confirmedAttendees"], message: "Cannot exceed expected registrations" });
    }
    if (values.guaranteedMeals > values.confirmedAttendees) {
      ctx.addIssue({ code: "custom", path: ["guaranteedMeals"], message: "Guarantee cannot exceed confirmed attendees" });
    }
    if (values.startTime && values.endTime && values.endTime <= values.startTime) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "End time must be after the start time" });
    }
    if (values.guaranteedMeals * values.mealPrice > values.spendingLimit) {
      ctx.addIssue({ code: "custom", path: ["spendingLimit"], message: "Spending limit is below the guaranteed commitment" });
    }
  });

type FormValues = z.infer<typeof schema>;

const STEPS = [
  { id: 1, title: "Event details", hint: "What is happening" },
  { id: 2, title: "Food requirements", hint: "What the campus needs" },
  { id: 3, title: "Restaurant", hint: "Who prepares it" },
  { id: 4, title: "Review", hint: "Forecast and approval" },
];

const STEP_FIELDS: Record<number, (keyof FormValues)[]> = {
  1: ["name", "category", "campus", "date", "startTime", "endTime", "expectedRegistrations", "confirmedAttendees"],
  2: ["mealName", "mealType", "guaranteedMeals", "flexibleCapacity", "mealPrice", "spendingLimit", "collectionTime"],
  3: ["restaurantId", "lockDeadline"],
  4: [],
};

export default function CreateEventPage() {
  const router = useRouter();
  const { state, createEvent } = useApp();
  const [step, setStep] = useState(1);
  const [approved, setApproved] = useState(false);

  const {
    register,
    handleSubmit,
    trigger,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      name: "Chitkara Robotics Sprint 2026",
      category: "Hackathon",
      campus: state.campus,
      date: todayISO(),
      startTime: "10:00",
      endTime: "18:00",
      expectedRegistrations: 120,
      confirmedAttendees: 96,
      mealName: "Veg Meal Box",
      mealType: "Veg",
      guaranteedMeals: 70,
      flexibleCapacity: 20,
      mealPrice: 100,
      spendingLimit: 10000,
      collectionTime: "13:00",
      restaurantId: "rest-campus-kitchen",
      lockDeadline: "12:00",
    },
  });

  const values = watch();
  const restaurant = state.restaurants.find((r) => r.id === values.restaurantId) ?? state.restaurants[0];
  const menu = RESTAURANT_MENUS[values.restaurantId] ?? RESTAURANT_MENUS["rest-campus-kitchen"];

  const forecast = useMemo(
    () =>
      buildForecast({
        registrations: values.expectedRegistrations || 0,
        confirmations: values.confirmedAttendees || 0,
        category: values.category,
        startTime: values.startTime || "10:00",
        endTime: values.endTime || "18:00",
        collectionTime: values.collectionTime || "13:00",
        comparables: state.comparables,
        maxExtraCapacity: restaurant?.maxExtraCapacity ?? 25,
      }),
    [values.expectedRegistrations, values.confirmedAttendees, values.category, values.startTime, values.endTime, values.collectionTime, state.comparables, restaurant],
  );

  const draftEvent: FestEvent = {
    id: "preview",
    name: values.name || "New event",
    category: values.category,
    campus: values.campus,
    date: values.date,
    checkInTime: values.startTime,
    startTime: values.startTime,
    endTime: values.endTime,
    expectedRegistrations: values.expectedRegistrations || 0,
    confirmedAttendees: values.confirmedAttendees || 0,
    mealType: values.mealType,
    mealName: values.mealName,
    guaranteedMeals: values.guaranteedMeals || 0,
    flexibleCapacity: values.flexibleCapacity || 0,
    mealPrice: values.mealPrice || 0,
    reservationFee: 200,
    spendingLimit: values.spendingLimit || 0,
    collectionTime: values.collectionTime,
    lockDeadline: values.lockDeadline,
    restaurantId: values.restaurantId,
    menuItems: menu,
    status: "confirmed",
    restaurantAck: "awaiting",
    finalQuantity: null,
    lockedAt: null,
    kitchenStatus: "awaiting",
    deadlineMissed: false,
    forecast,
    registeredStudentIds: [],
    confirmedStudentIds: [],
    createdAt: new Date().toISOString(),
    image: restaurant?.image ?? "/food/veg-meal-box.jpg",
  };

  const finance = computeFinance(draftEvent, forecast.predicted);
  const commitment = (values.guaranteedMeals || 0) * (values.mealPrice || 0) + 200;

  async function next() {
    const valid = await trigger(STEP_FIELDS[step]);
    if (!valid) return;
    if (step < 4) setStep(step + 1);
  }

  function onSubmit(data: FormValues) {
    if (!approved) return;
    const eventForecast = buildForecast({
      registrations: data.expectedRegistrations,
      confirmations: data.confirmedAttendees,
      category: data.category,
      startTime: data.startTime,
      endTime: data.endTime,
      collectionTime: data.collectionTime,
      comparables: state.comparables,
      maxExtraCapacity: restaurant?.maxExtraCapacity ?? 25,
    });
    const registered = state.students.slice(0, data.expectedRegistrations).map((s) => s.id);
    const confirmed = state.students.slice(0, data.confirmedAttendees).map((s) => s.id);
    const id = `evt-${Date.now().toString(36)}`;
    const event: FestEvent = {
      id,
      name: data.name,
      category: data.category,
      campus: data.campus,
      date: data.date,
      checkInTime: data.startTime,
      startTime: data.startTime,
      endTime: data.endTime,
      expectedRegistrations: data.expectedRegistrations,
      confirmedAttendees: data.confirmedAttendees,
      mealType: data.mealType,
      mealName: data.mealName,
      guaranteedMeals: data.guaranteedMeals,
      flexibleCapacity: data.flexibleCapacity,
      mealPrice: data.mealPrice,
      reservationFee: 200,
      spendingLimit: data.spendingLimit,
      collectionTime: data.collectionTime,
      lockDeadline: data.lockDeadline,
      restaurantId: data.restaurantId,
      menuItems: menu,
      status: "confirmed",
      restaurantAck: "awaiting",
      finalQuantity: null,
      lockedAt: null,
      kitchenStatus: "awaiting",
      deadlineMissed: false,
      forecast: eventForecast,
      registeredStudentIds: registered,
      confirmedStudentIds: confirmed,
      createdAt: new Date().toISOString(),
      image: restaurant?.image ?? "/food/veg-meal-box.jpg",
    };
    createEvent(event);
    router.push(`/demo/organiser/events/${id}`);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="New flexible booking"
        title="Create event"
        description="Four steps to a booking that only pays for meals students actually ask for."
      />

      {/* stepper */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[10px] border border-line bg-line sm:grid-cols-4">
        {STEPS.map((item) => {
          const done = item.id < step;
          const active = item.id === step;
          return (
            <button
              key={item.id}
              onClick={() => item.id < step && setStep(item.id)}
              className={`flex items-start gap-2.5 bg-paper px-4 py-3 text-left transition-colors ${
                active ? "border-b-2 border-orange sm:border-b-2" : done ? "hover:bg-sand/60" : "opacity-70"
              }`}
            >
              <span
                className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border text-[10px] font-semibold ${
                  done
                    ? "border-positive bg-positive text-white"
                    : active
                      ? "border-orange bg-orange text-white"
                      : "border-line-strong text-muted"
                }`}
              >
                {done ? <Check className="size-3" /> : item.id}
              </span>
              <span>
                <span className={`block text-[11.5px] font-semibold ${active ? "text-ink" : "text-ink-600"}`}>{item.title}</span>
                <span className="block text-[10px] text-muted">{item.hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 xl:grid-cols-[1.55fr_1fr]">
        <div className="space-y-4">
          {step === 1 && (
            <Card>
              <CardHeader title="Event details" description="Tell the kitchen what kind of gathering this is." />
              <div className="grid grid-cols-1 gap-3.5 px-5 py-4 sm:grid-cols-2">
                <Field label="Event name" error={errors.name?.message} className="sm:col-span-2">
                  <Input {...register("name")} placeholder="e.g. Chitkara Tech Hackathon 2026" />
                </Field>
                <Field label="Event category" error={errors.category?.message}>
                  <Select {...register("category")}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Campus" error={errors.campus?.message}>
                  <Select {...register("campus")}>
                    {[
                      "Chitkara University, Punjab",
                      "Chitkara University, Himachal",
                      "LPU, Jalandhar",
                      "VIT, Vellore",
                    ].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Event date" error={errors.date?.message}>
                  <Input type="date" {...register("date")} />
                </Field>
                <Field label="Event start time" error={errors.startTime?.message}>
                  <Input type="time" {...register("startTime")} />
                </Field>
                <Field label="Event end time" error={errors.endTime?.message}>
                  <Input type="time" {...register("endTime")} />
                </Field>
                <Field label="Expected registrations" hint="registration cap" error={errors.expectedRegistrations?.message}>
                  <Input type="number" {...register("expectedRegistrations", { valueAsNumber: true })} />
                </Field>
                <Field label="Confirmed attendees" hint="RSVP yes" error={errors.confirmedAttendees?.message}>
                  <Input type="number" {...register("confirmedAttendees", { valueAsNumber: true })} />
                </Field>
              </div>
            </Card>
          )}

          {step === 2 && (
            <Card>
              <CardHeader
                title="Food requirements"
                description="Guarantee a safe base, reserve flexible capacity for the rest."
              />
              <div className="grid grid-cols-1 gap-3.5 px-5 py-4 sm:grid-cols-2">
                <Field label="Meal name" error={errors.mealName?.message}>
                  <Input {...register("mealName")} placeholder="Veg Meal Box" />
                </Field>
                <Field label="Meal type" error={errors.mealType?.message}>
                  <Select {...register("mealType")}>
                    <option value="Veg">Vegetarian</option>
                    <option value="Non-veg">Non-vegetarian</option>
                    <option value="Mixed">Mixed</option>
                  </Select>
                </Field>
                <Field
                  label="Guaranteed meals"
                  hint="paid even if not eaten"
                  error={errors.guaranteedMeals?.message}
                >
                  <Input type="number" {...register("guaranteedMeals", { valueAsNumber: true })} />
                </Field>
                <Field label="Optional flexible capacity" hint="reserved kitchen slots" error={errors.flexibleCapacity?.message}>
                  <Input type="number" {...register("flexibleCapacity", { valueAsNumber: true })} />
                </Field>
                <Field label="Per-meal budget (₹)" error={errors.mealPrice?.message}>
                  <Input type="number" {...register("mealPrice", { valueAsNumber: true })} />
                </Field>
                <Field label="Total spending limit (₹)" error={errors.spendingLimit?.message}>
                  <Input type="number" {...register("spendingLimit", { valueAsNumber: true })} />
                </Field>
                <Field label="Meal collection time" error={errors.collectionTime?.message}>
                  <Input type="time" {...register("collectionTime")} />
                </Field>
                <div className="rounded-[8px] border border-line bg-sand/60 px-3 py-2.5">
                  <p className="label-xs">Initial commitment</p>
                  <p className="num mt-1 text-[17px] font-medium">{money(commitment)}</p>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                    {(values.guaranteedMeals || 0)} × {money(values.mealPrice || 0)} + ₹200 reservation fee
                  </p>
                </div>
              </div>
            </Card>
          )}

          {step === 3 && (
            <Card>
              <CardHeader title="Restaurant selection" description="Compare kitchen capacity before you commit." />
              <div className="space-y-2.5 px-5 py-4">
                {state.restaurants.map((r) => {
                  const selected = values.restaurantId === r.id;
                  const menuItems = RESTAURANT_MENUS[r.id] ?? [];
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setValue("restaurantId", r.id, { shouldValidate: true });
                        setValue("mealPrice", r.id === "rest-chai-unit" ? 80 : 100);
                      }}
                      className={`w-full rounded-[10px] border px-3.5 py-3 text-left transition-colors ${
                        selected ? "border-orange bg-orange-tint/35" : "border-line hover:border-ink/25 hover:bg-sand/50"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <span className={`mt-0.5 grid size-8 place-items-center rounded-md border ${selected ? "border-orange/40 bg-paper text-orange-dark" : "border-line bg-sand text-ink-600"}`}>
                            <Store className="size-4" />
                          </span>
                          <div>
                            <p className="text-[12.5px] font-semibold text-ink">{r.name}</p>
                            <p className="text-[10.5px] text-muted">
                              {r.area} · {r.cuisine} · ★ {r.rating}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="num text-[12px] font-medium">{money(100)} / meal</p>
                          <p className="text-[10px] text-muted">₹200 reservation fee</p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {menuItems.map((m) => (
                          <span key={m.name} className="rounded border border-line bg-paper px-1.5 py-0.5 text-[10px] text-ink-600">
                            {m.name}
                          </span>
                        ))}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-line/80 pt-2 text-[10px] text-muted">
                        <span>Prep {r.prepMinutes} min</span>
                        <span>Max extra {r.maxExtraCapacity} meals</span>
                        <span>Confirmation deadline {clock(values.lockDeadline || "12:00")}</span>
                      </div>
                    </button>
                  );
                })}
                {errors.restaurantId && <p className="text-[11px] font-medium text-danger">{errors.restaurantId.message}</p>}
                <div className="grid grid-cols-1 gap-3.5 pt-1 sm:grid-cols-2">
                  <Field label="Kitchen confirmation deadline" hint="final quantity lock" error={errors.lockDeadline?.message}>
                    <Input type="time" {...register("lockDeadline")} />
                  </Field>
                  <Field label="Menu notes" hint="optional for prototype">
                    <Textarea
                      defaultValue="Jain option on request. Nut-free kitchen line."
                      className="min-h-[40px] h-10 py-2 text-[12px]"
                      readOnly
                    />
                  </Field>
                </div>
              </div>
            </Card>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <ForecastPanel forecast={forecast} />
              <FinancePanel event={draftEvent} finance={finance} />

              <Card>
                <CardHeader title="Booking review" description="Confirm the details you will send to the kitchen." />
                <div className="grid grid-cols-1 gap-x-8 px-5 py-3 sm:grid-cols-2">
                  <div>
                    <DataRow label="Event" value={values.name} mono={false} />
                    <DataRow label="Category" value={values.category} mono={false} />
                    <DataRow label="Campus" value={values.campus} mono={false} />
                    <DataRow label="Date" value={values.date ? dateLabel(values.date) : "—"} mono={false} />
                    <DataRow label="Meal window" value={`${clock(values.collectionTime || "13:00")} · ${values.mealType}`} />
                  </div>
                  <div>
                    <DataRow label="Restaurant" value={restaurant?.name ?? "—"} mono={false} />
                    <DataRow label="Guaranteed + flexible" value={`${values.guaranteedMeals} + ${values.flexibleCapacity}`} />
                    <DataRow label="Meal price" value={money(values.mealPrice || 0)} />
                    <DataRow label="Reservation fee" value={money(200)} />
                    <DataRow label="Initial commitment" value={money(commitment)} />
                  </div>
                </div>
                <div className="mx-5 mb-4 rounded-[8px] border border-line bg-sand/60 px-3.5 py-3">
                  <div className="flex items-start gap-2">
                    <Info className="mt-0.5 size-3.5 shrink-0 text-muted" />
                    <p className="text-[11px] leading-relaxed text-muted">
                      The forecast is a deterministic estimate from seeded comparable events. It is not a trained
                      model and does not use live Swiggy data. You stay in control of the final quantity.
                    </p>
                  </div>
                </div>
                <div className="border-t border-line px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => setApproved((v) => !v)}
                    className="flex w-full items-start gap-2 text-left"
                  >
                    <span
                      className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border ${
                        approved ? "border-orange bg-orange text-white" : "border-line-strong bg-paper"
                      }`}
                    >
                      {approved && <Check className="size-3" />}
                    </span>
                    <span className="text-[11.5px] leading-relaxed text-ink-600">
                      I approve this booking: {values.guaranteedMeals} guaranteed meals, {values.flexibleCapacity} flexible
                      slots, {money(commitment)} initial commitment.
                    </span>
                  </button>
                </div>
              </Card>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              icon={<ArrowLeft className="size-4" />}
              onClick={() => (step === 1 ? router.push("/demo/organiser/events") : setStep(step - 1))}
            >
              {step === 1 ? "Cancel" : "Back"}
            </Button>
            {step < 4 ? (
              <Button type="button" onClick={next} icon={<ArrowRight className="size-4" />}>
                Continue to {STEPS[step].title.toLowerCase()}
              </Button>
            ) : (
              <Button type="submit" disabled={!approved || isSubmitting} icon={<Check className="size-4" />}>
                Approve and book
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Planning summary" action={<Badge tone="orange" dot>Draft</Badge>} />
            <div className="px-4 py-3">
              <div className="flex items-baseline justify-between">
                <div>
                  <p className="label-xs">Predicted meal demand</p>
                  <p className="num mt-1 text-[26px] font-medium leading-none">{forecast.predicted}</p>
                </div>
                <Badge tone="ink">{Math.round(forecast.confidence * 100)}% confidence</Badge>
              </div>
              <p className="mt-1.5 text-[10.5px] text-muted">
                Range {forecast.lower}–{forecast.upper} meals
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
                <div className="rounded-md border border-line px-2.5 py-2">
                  <p className="label-xs">Guarantee</p>
                  <p className="num mt-0.5 text-[15px] font-medium">{values.guaranteedMeals}</p>
                </div>
                <div className="rounded-md border border-line px-2.5 py-2">
                  <p className="label-xs">Flexible</p>
                  <p className="num mt-0.5 text-[15px] font-medium">{values.flexibleCapacity}</p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="mt-2.5 w-full"
                icon={<Sparkles className="size-3.5" />}
                onClick={() => {
                  setValue("guaranteedMeals", forecast.recommendedGuaranteed, { shouldValidate: true });
                  setValue("flexibleCapacity", forecast.recommendedFlexible, { shouldValidate: true });
                }}
              >
                Use recommended split
              </Button>
              <div className="mt-3 space-y-1 border-t border-line pt-2.5">
                <DataRow label="Fixed booking cost" value={money(finance.traditionalTotal)} />
                <DataRow label="Initial commitment" value={money(commitment)} />
                <DataRow label="Max exposure" value={money(finance.maxExposure)} />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Menu preview" description={restaurant?.name} />
            <div className="flex gap-3 px-4 py-3">
              <div className="size-16 shrink-0 overflow-hidden rounded-md border border-line bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={restaurant?.image ?? "/food/veg-meal-box.jpg"} alt={values.mealName} className="size-full object-cover" />
              </div>
              <div className="min-w-0">
                <p className="text-[12px] font-semibold">{values.mealName}</p>
                <p className="mt-0.5 text-[10.5px] text-muted">{restaurant?.cuisine}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {menu.slice(0, 4).map((m) => (
                    <span key={m.name} className="rounded border border-line bg-sand/70 px-1.5 py-0.5 text-[9.5px] text-ink-600">
                      {m.name}
                    </span>
                  ))}
                  <span className="rounded border border-line bg-sand/70 px-1.5 py-0.5 text-[9.5px] text-muted">
                    +{Math.max(0, menu.length - 4)}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 border-t border-line px-4 py-2.5 text-[10.5px] text-muted">
              <ChefHat className="size-3" /> Prep {restaurant?.prepMinutes} min · kitchen confirms by{" "}
              {clock(values.lockDeadline || "12:00")}
            </div>
          </Card>

          <Card>
            <CardHeader title="Journey" />
            <div className="space-y-2 px-4 py-3">
              {[
                { icon: CalendarDays, text: "Event details and confirmations", done: step > 1 },
                { icon: UtensilsCrossed, text: "Guaranteed and flexible meals", done: step > 2 },
                { icon: MapPin, text: "Kitchen partner and deadline", done: step > 3 },
                { icon: Check, text: "Forecast review and approval", done: false },
              ].map((row) => {
                const Icon = row.icon;
                return (
                  <div key={row.text} className="flex items-center gap-2">
                    <span className={`grid size-5 place-items-center rounded-full border ${row.done ? "border-positive bg-positive-tint text-positive" : "border-line bg-sand text-muted"}`}>
                      <Icon className="size-3" />
                    </span>
                    <span className={`text-[11px] ${row.done ? "text-ink" : "text-muted"}`}>{row.text}</span>
                    {row.done && <Check className="ml-auto size-3 text-positive" />}
                  </div>
                );
              })}
            </div>
            <p className="border-t border-line px-4 py-2.5 text-[10px] leading-relaxed text-muted">
              The shared demo state caps flexible capacity at {clamp(restaurant?.maxExtraCapacity ?? 25, 0, 60)} extra
              meals for {restaurant?.name}.
            </p>
          </Card>
        </div>
      </form>
    </div>
  );
}
