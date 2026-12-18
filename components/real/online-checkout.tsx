"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RealSnapshot } from "@/lib/real/types";
import { money } from "@/lib/utils";
import { Button } from "./ui";

type Step = "opening" | "form" | "processing" | "success" | "error";
type Method = "card" | "upi";

interface Intent {
  intentId: string;
  amount: number;
  currency: string;
  eventId: string;
  eventName: string;
  payee: string;
}

export function OnlineCheckout({
  open,
  onClose,
  eventId,
  onPaid,
}: {
  open: boolean;
  onClose: () => void;
  eventId: string;
  onPaid: (state: RealSnapshot, message: string) => void;
}) {
  const [step, setStep] = useState<Step>("opening");
  const [error, setError] = useState("");
  const [intent, setIntent] = useState<Intent | null>(null);
  const [reference, setReference] = useState("");
  const [method, setMethod] = useState<Method>("card");
  const [card, setCard] = useState({ number: "", name: "", expiry: "", cvv: "" });
  const [upi, setUpi] = useState("");
  const [formError, setFormError] = useState("");
  const onPaidRef = useRef(onPaid);

  useEffect(() => {
    onPaidRef.current = onPaid;
  }, [onPaid]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setStep("opening");
    setError("");
    setFormError("");
    setIntent(null);
    setReference("");
    setCard({ number: "", name: "", expiry: "", cvv: "" });
    setUpi("");
    (async () => {
      try {
        const res = await fetch("/api/payment/online/intent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId }),
        });
        const json = (await res.json()) as { ok: boolean; message?: string; intent?: Intent };
        if (cancelled) return;
        if (!json.ok || !json.intent) {
          setError(json.message ?? "Could not open the payment page.");
          setStep("error");
          return;
        }
        setIntent(json.intent);
        setStep("form");
      } catch {
        if (cancelled) return;
        setError("Network error. Check your connection and try again.");
        setStep("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, eventId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && step !== "processing") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, step, onClose]);

  function validate() {
    if (method === "card") {
      const digits = card.number.replace(/\D/g, "");
      if (digits.length !== 16) return "Enter a 16-digit card number.";
      if (!/^\d{2}\/\d{2}$/.test(card.expiry)) return "Enter the expiry as MM/YY.";
      const mm = Number(card.expiry.slice(0, 2));
      if (mm < 1 || mm > 12) return "Expiry month must be between 01 and 12.";
      if (!/^\d{3,4}$/.test(card.cvv)) return "Enter a 3-digit CVV.";
      if (card.name.trim().length < 2) return "Enter the name on the card.";
      return "";
    }
    if (!/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi.trim())) return "Enter a valid UPI ID, like name@bank.";
    return "";
  }

  async function pay() {
    if (!intent) return;
    const problem = validate();
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError("");
    setStep("processing");
    // Short, realistic wait for the "bank" before the server confirms the payment.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    try {
      const res = await fetch("/api/payment/online/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intentId: intent.intentId }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string; state?: RealSnapshot; data?: { reference?: string } };
      if (!json.ok || !json.state) {
        setError(json.message ?? "Payment could not be completed.");
        setStep("error");
        return;
      }
      setReference(json.data?.reference ?? intent.intentId);
      setStep("success");
      onPaidRef.current(json.state, json.message ?? "Online payment confirmed.");
    } catch {
      setError("Network error while confirming the payment. Check your bill before trying again.");
      setStep("error");
    }
  }

  function reset() {
    onClose();
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6">
          <motion.div
            className="absolute inset-0 bg-ink/65"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => step !== "processing" && onClose()}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Online payment checkout"
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[26px] border border-line bg-paper pwa-safe-bottom shadow-pop sm:max-w-[440px] sm:rounded-[26px]"
          >
            {/* checkout header */}
            <div className="relative shrink-0 overflow-hidden bg-ink px-5 pb-5 pt-5 text-ivory">
              <div className="pointer-events-none absolute inset-0 real-hairline-dark" aria-hidden />
              <span className="pointer-events-none absolute -right-16 -top-16 size-[180px] rounded-full bg-orange/25 blur-[60px]" aria-hidden />
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="grid size-7 place-items-center rounded-[9px] bg-orange font-grotesk text-[13px] font-bold text-white">F</span>
                  <div>
                    <p className="font-grotesk text-[13px] font-semibold leading-tight tracking-[-0.01em]">FlexiFest Pay</p>
                    <p className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-ivory/45">Secure checkout</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-orange/40 bg-orange/15 px-2 py-[3px] font-mono text-[8.5px] uppercase tracking-[0.1em] text-orange">
                    Test mode
                  </span>
                  {step !== "processing" && step !== "success" && (
                    <button
                      onClick={onClose}
                      aria-label="Close checkout"
                      className="grid size-8 place-items-center rounded-full text-ivory/60 transition-colors hover:bg-white/10 hover:text-ivory"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="relative mt-5">
                <p className="text-[11.5px] text-ivory/55">Paying {intent?.payee ?? "kitchen"}</p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="num text-[34px] font-medium leading-none tracking-[-0.04em]">
                    {intent ? money(intent.amount) : "—"}
                  </p>
                  <p className="truncate text-[11.5px] text-ivory/50">{intent?.eventName ?? "Event meal bill"}</p>
                </div>
              </div>
            </div>

            {/* checkout body */}
            <div className="min-h-[300px] flex-1 overflow-y-auto px-5 py-5">
              {step === "opening" && (
                <div className="flex h-[260px] flex-col items-center justify-center gap-3 text-center">
                  <Loader2 className="size-6 animate-spin text-orange" />
                  <p className="text-[12.5px] font-semibold text-ink">Opening secure checkout…</p>
                  <p className="text-[11px] text-muted">Fetching your current bill…</p>
                </div>
              )}

              {step === "error" && (
                <div className="flex h-[260px] flex-col items-center justify-center gap-3 text-center">
                  <span className="grid size-12 place-items-center rounded-full bg-danger-tint text-danger">
                    <XCircle className="size-6" />
                  </span>
                  <p className="font-grotesk text-[16px] font-semibold text-ink">Payment not started</p>
                  <p className="max-w-[280px] text-[12px] leading-relaxed text-muted">{error}</p>
                  <div className="mt-2 flex gap-2">
                    <Button variant="secondary" size="sm" onClick={onClose}>
                      Close
                    </Button>
                  </div>
                </div>
              )}

              {step === "form" && intent && (
                <div>
                  <div className="flex gap-1 rounded-full border border-line bg-sand p-1" role="tablist">
                    <button
                      role="tab"
                      aria-selected={method === "card"}
                      onClick={() => {
                        setMethod("card");
                        setFormError("");
                      }}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[12px] font-semibold transition-all ${
                        method === "card" ? "bg-ink text-ivory shadow-sm" : "text-muted hover:text-ink"
                      }`}
                    >
                      <CreditCard className="size-3.5" /> Card
                    </button>
                    <button
                      role="tab"
                      aria-selected={method === "upi"}
                      onClick={() => {
                        setMethod("upi");
                        setFormError("");
                      }}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[12px] font-semibold transition-all ${
                        method === "upi" ? "bg-ink text-ivory shadow-sm" : "text-muted hover:text-ink"
                      }`}
                    >
                      <Smartphone className="size-3.5" /> UPI
                    </button>
                  </div>

                  {method === "card" ? (
                    <div className="mt-4 space-y-3.5">
                      <div>
                        <label className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-ink-600">
                          <span>Card number</span>
                          <span className="flex gap-1 font-mono text-[8.5px] font-medium uppercase tracking-[0.06em] text-muted">
                            <span className="rounded border border-line px-1.5 py-0.5">VISA</span>
                            <span className="rounded border border-line px-1.5 py-0.5">MC</span>
                            <span className="rounded border border-line px-1.5 py-0.5">RuPay</span>
                          </span>
                        </label>
                        <div className="relative">
                          <CreditCard className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
                          <input
                            value={card.number}
                            onChange={(e) =>
                              setCard({
                                ...card,
                                number: e.target.value
                                  .replace(/\D/g, "")
                                  .slice(0, 16)
                                  .replace(/(\d{4})(?=\d)/g, "$1 "),
                              })
                            }
                            inputMode="numeric"
                            autoComplete="cc-number"
                            placeholder="4242 4242 4242 4242"
                            className="num h-11 w-full rounded-xl border border-line-strong bg-paper pl-10 pr-3 text-[16px] tracking-wide text-ink placeholder:text-muted/50 focus:border-orange focus:outline-none focus:ring-4 focus:ring-orange/12 sm:text-[13.5px]"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] font-semibold text-ink-600">Name on card</label>
                        <input
                          value={card.name}
                          onChange={(e) => setCard({ ...card, name: e.target.value.slice(0, 60) })}
                          autoComplete="cc-name"
                          placeholder="Aarav Sharma"
                          className="h-11 w-full rounded-xl border border-line-strong bg-paper px-3.5 text-[16px] text-ink placeholder:text-muted/50 focus:border-orange focus:outline-none focus:ring-4 focus:ring-orange/12 sm:text-[13.5px]"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1.5 block text-[11px] font-semibold text-ink-600">Expiry</label>
                          <input
                            value={card.expiry}
                            onChange={(e) => {
                              const raw = e.target.value.replace(/\D/g, "").slice(0, 4);
                              setCard({ ...card, expiry: raw.length > 2 ? `${raw.slice(0, 2)}/${raw.slice(2)}` : raw });
                            }}
                            inputMode="numeric"
                            autoComplete="cc-exp"
                            placeholder="MM/YY"
                            className="num h-11 w-full rounded-xl border border-line-strong bg-paper px-3.5 text-[16px] text-ink placeholder:text-muted/50 focus:border-orange focus:outline-none focus:ring-4 focus:ring-orange/12 sm:text-[13.5px]"
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-[11px] font-semibold text-ink-600">CVV</label>
                          <input
                            value={card.cvv}
                            onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                            type="password"
                            inputMode="numeric"
                            autoComplete="cc-csc"
                            placeholder="•••"
                            className="num h-11 w-full rounded-xl border border-line-strong bg-paper px-3.5 text-[16px] text-ink placeholder:text-muted/50 focus:border-orange focus:outline-none focus:ring-4 focus:ring-orange/12 sm:text-[13.5px]"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3.5">
                      <div>
                        <label className="mb-1.5 block text-[11px] font-semibold text-ink-600">UPI ID</label>
                        <div className="relative">
                          <Smartphone className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
                          <input
                            value={upi}
                            onChange={(e) => setUpi(e.target.value.slice(0, 80))}
                            placeholder="yourname@okbank"
                            autoComplete="off"
                            className="h-11 w-full rounded-xl border border-line-strong bg-paper pl-10 pr-3.5 text-[16px] text-ink placeholder:text-muted/50 focus:border-orange focus:outline-none focus:ring-4 focus:ring-orange/12 sm:text-[13.5px]"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {["GPay", "PhonePe", "Paytm"].map((app) => (
                          <div key={app} className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-sand/60 py-2 text-[11px] font-semibold text-ink-600">
                            <Landmark className="size-3.5 text-orange" /> {app}
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted">
                        You will get a collect request on your UPI app. Approve it to finish the payment.
                      </p>
                    </div>
                  )}

                  {formError && (
                    <p role="alert" className="mt-3 rounded-xl border border-danger/30 bg-danger-tint px-3 py-2 text-[11.5px] text-danger">
                      {formError}
                    </p>
                  )}

                  <Button onClick={() => void pay()} size="lg" className="mt-4 w-full" icon={<Lock className="size-4" />}>
                    Pay {money(intent.amount)}
                  </Button>

                  <div className="mt-3 flex items-start justify-between gap-3 border-t border-line pt-3">
                    <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-muted">
                      <ShieldCheck className="mt-0.5 size-3 shrink-0 text-positive" />
                      This is a test checkout. No real money moves and no card details are saved or sent.
                    </p>
                    <button
                      onClick={onClose}
                      className="flex shrink-0 items-center gap-1 text-[10.5px] font-medium text-muted hover:text-ink"
                    >
                      <ArrowLeft className="size-3" /> Back
                    </button>
                  </div>
                </div>
              )}

              {step === "processing" && (
                <div className="flex h-[260px] flex-col items-center justify-center gap-4 text-center">
                  <div className="relative grid size-14 place-items-center rounded-full border border-line bg-sand">
                    <Loader2 className="size-6 animate-spin text-orange" />
                  </div>
                  <div>
                    <p className="font-grotesk text-[16px] font-semibold text-ink">Processing payment…</p>
                    <p className="mt-1 text-[11.5px] text-muted">Connecting to your bank. Do not close this window.</p>
                  </div>
                  <p className="num text-[11px] text-muted">{intent ? money(intent.amount) : ""} · {method === "card" ? "Card" : "UPI"}</p>
                </div>
              )}

              {step === "success" && intent && (
                <div className="flex flex-col items-center gap-3 px-1 py-3 text-center">
                  <motion.span
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 260, damping: 18 }}
                    className="grid size-14 place-items-center rounded-full bg-positive-tint text-positive"
                  >
                    <CheckCircle2 className="size-8" />
                  </motion.span>
                  <p className="font-grotesk text-[20px] font-semibold tracking-[-0.02em] text-ink">Payment successful</p>
                  <p className="num text-[26px] font-medium leading-none tracking-[-0.04em] text-ink">{money(intent.amount)}</p>
                  <p className="text-[11.5px] text-muted">Paid to {intent.payee} for {intent.eventName}</p>

                  <div className="mt-3 w-full space-y-2 rounded-[16px] border border-line bg-sand/50 px-4 py-3 text-left text-[11.5px]">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted">Reference</span>
                      <span className="num font-medium text-ink">{reference}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted">Method</span>
                      <span className="font-medium text-ink">{method === "card" ? "Card ending ••••" : "UPI"}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted">Status</span>
                      <span className="inline-flex items-center gap-1 font-medium text-positive">
                        <BadgeCheck className="size-3.5" /> Captured
                      </span>
                    </div>
                  </div>

                  <Button onClick={reset} size="lg" className="mt-3 w-full">
                    Done
                  </Button>
                  <p className="flex items-center gap-1.5 text-[10px] text-muted">
                    <Building2 className="size-3" /> Test receipt · no real bank transfer
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
