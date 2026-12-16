"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Plug, RefreshCw, Search, ShoppingCart, Star, Trash2, Unplug } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input } from "@/components/real/ui";
import { PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import type { SwiggyAddress, SwiggyCart, SwiggyMenuSearchItem, SwiggyRestaurant, SwiggyStoredOrder } from "@/lib/real/types";

interface PaymentMethodOption {
  id: string;
  groupName?: string;
  displayName?: string;
  kind?: string;
  enabled?: boolean;
}

interface CheckoutOrder {
  id: string;
  swiggyOrderId: string;
  status: string;
  paymentStatus?: string;
  restaurantName?: string | null;
  totalAmount?: number | string | null;
  addressId?: string;
  paasId?: string | null;
  upiIntentUrl?: string | null;
  bridgeUrl?: string | null;
  isQrFlow?: boolean;
  cartId?: string | null;
  lat?: number;
  lng?: number;
  items?: unknown;
}

interface TrackedOrder {
  orderId: string;
  title: string;
  subtitle: string;
  etaText?: string;
  orderStatus: string;
  progressPercentage?: string;
}

const inputClass = "h-10 w-full rounded-[12px] border border-line bg-paper px-3 text-[13px] text-ink outline-none focus:border-ink/40";

function defaultCartItem(item: SwiggyMenuSearchItem, quantity: number): Record<string, unknown> | null {
  if (!item.menuItemId) return null;
  const base: Record<string, unknown> = { menu_item_id: item.menuItemId, quantity };
  if (Array.isArray(item.variantsV2) && item.variantsV2.length > 0) {
    const groups = (item.variantsV2 as Record<string, unknown>[]).map((group) => {
      const variations = Array.isArray(group.variations) ? (group.variations as Record<string, unknown>[]) : [];
      const chosen = variations.find((v) => v.default === 1 || v.default === true) ?? variations.find((v) => v.inStock !== 0) ?? variations[0];
      if (!chosen) return null;
      return { groupId: group.groupId, name: group.name, variations: [chosen] };
    }).filter(Boolean);
    if (groups.length > 0) base.variantsV2 = groups;
  } else if (Array.isArray(item.variations) && item.variations.length > 0) {
    const vars = item.variations as Record<string, unknown>[];
    const chosen = vars.find((v) => v.default === 1 || v.default === true) ?? vars.find((v) => v.inStock !== 0) ?? vars[0];
    if (chosen) base.variations = [chosen];
  }
  return base;
}

function methodToPlaceArgs(method: PaymentMethodOption) {
  if (method.id === "SwiggyPay") return { paymentMethod: "SwiggyPay" };
  const group = method.groupName || "";
  if (/UPI/i.test(group) || /UPI/i.test(method.id)) return { paymentMethod: "UPI", intentApp: method.id };
  if (/CASH|COD/i.test(group) || /CASH|COD/i.test(method.id) || /cash/i.test(method.displayName || "")) return { paymentMethod: "Cash" };
  return { paymentMethod: group || method.id };
}

export default function OrganiserSwiggyPage() {
  const { state, loading, refresh, toast } = useReal();
  const [banner, setBanner] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [tools, setTools] = useState<{ name: string; description: string }[] | null>(null);
  const [toolsError, setToolsError] = useState("");
  const [toolsLoading, setToolsLoading] = useState(false);
  const [addresses, setAddresses] = useState<SwiggyAddress[]>([]);
  const [addressId, setAddressId] = useState("");
  const [addressError, setAddressError] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SwiggyRestaurant[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [importingId, setImportingId] = useState("");
  const [imported, setImported] = useState("");

  // Ordering state
  const [orderRestaurant, setOrderRestaurant] = useState<{ id: string; name: string } | null>(null);
  const [dishQuery, setDishQuery] = useState("");
  const [dishes, setDishes] = useState<SwiggyMenuSearchItem[] | null>(null);
  const [dishesLoading, setDishesLoading] = useState(false);
  const [dishesError, setDishesError] = useState("");
  const [cart, setCart] = useState<SwiggyCart | null>(null);
  const [cartBusy, setCartBusy] = useState(false);
  const [coupons, setCoupons] = useState<{ code: string; title?: string; subtitle?: string; applicable: boolean }[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [methods, setMethods] = useState<PaymentMethodOption[] | null>(null);
  const [selectedMethodId, setSelectedMethodId] = useState("");
  const [payAmount, setPayAmount] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [checkoutOrder, setCheckoutOrder] = useState<CheckoutOrder | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<{ status: string; confirmed: boolean; terminal: boolean; message?: string } | null>(null);
  const [storedOrders, setStoredOrders] = useState<SwiggyStoredOrder[]>([]);
  const [tracked, setTracked] = useState<TrackedOrder[]>([]);
  const connected = Boolean(state?.meta.swiggy.connected);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("swiggy") === "connected") {
      setBanner({ tone: "success", text: "Swiggy account connected. Load your addresses, search restaurants, import a menu, or order directly on Swiggy." });
      window.history.replaceState({}, "", "/organiser/swiggy");
    } else if (params.get("swiggy_error")) {
      setBanner({ tone: "error", text: params.get("swiggy_error") || "Swiggy connection failed." });
      window.history.replaceState({}, "", "/organiser/swiggy");
    }
  }, []);

  async function loadTools(force = false) {
    if (!connected) return;
    setToolsLoading(true);
    setToolsError("");
    try {
      const res = await fetch(`/api/swiggy/tools${force ? "?refresh=1" : ""}`, { cache: "no-store" });
      const json = (await res.json()) as { ok: boolean; tools?: { name: string; description: string }[]; message?: string };
      if (json.ok) setTools(json.tools ?? []);
      else setToolsError(json.message ?? "Could not load Swiggy tools.");
    } catch {
      setToolsError("Network error while loading Swiggy tools.");
    } finally {
      setToolsLoading(false);
    }
  }

  async function loadAddresses() {
    setAddressError("");
    try {
      const res = await fetch("/api/swiggy/addresses", { cache: "no-store" });
      const json = (await res.json()) as { ok: boolean; addresses?: SwiggyAddress[]; message?: string };
      if (json.ok) {
        setAddresses(json.addresses ?? []);
        if (!addressId && json.addresses?.[0]) setAddressId(json.addresses[0].id);
      } else {
        setAddressError(json.message ?? "Could not load Swiggy addresses.");
      }
    } catch {
      setAddressError("Network error while loading Swiggy addresses.");
    }
  }

  async function loadOrders() {
    try {
      const res = await fetch("/api/swiggy/order", { cache: "no-store" });
      const json = (await res.json()) as { ok: boolean; orders?: SwiggyStoredOrder[] };
      if (json.ok) setStoredOrders(json.orders ?? []);
    } catch {
      /* history is best effort */
    }
  }

  useEffect(() => {
    if (!connected) return;
    void loadTools();
    void loadAddresses();
    void loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading Swiggy link…</div>;
  const kitchen = state.restaurants.find((r) => r.id === state.currentRestaurantId) ?? state.restaurants[0];
  const menu = kitchen?.menu ?? [];

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setResults(null);
    try {
      const res = await fetch("/api/swiggy/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: query.trim(), ...(addressId ? { addressId } : {}) }),
      });
      const json = (await res.json()) as { ok: boolean; results?: SwiggyRestaurant[]; message?: string };
      if (!json.ok) {
        setBanner({ tone: "error", text: json.message ?? "Swiggy search failed." });
        setResults([]);
      } else {
        setResults(json.results ?? []);
        setBanner(null);
      }
    } catch {
      setBanner({ tone: "error", text: "Network error while contacting Swiggy." });
    } finally {
      setSearching(false);
    }
  }

  async function importMenu(r: SwiggyRestaurant) {
    if (!r.restaurantId) return;
    setImportingId(r.restaurantId);
    setImported("");
    try {
      const res = await fetch("/api/swiggy/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: r.restaurantId,
          name: r.name,
          area: r.area,
          cuisine: r.cuisine,
          rating: r.rating,
          ...(addressId ? { addressId } : {}),
        }),
      });
      const json = (await res.json()) as { ok: boolean; imported?: number; message?: string };
      if (json.ok) {
        setImported(`${json.imported ?? 0} dishes imported from ${r.name}. This kitchen is now available when you create an event.`);
        toast("Menu imported from Swiggy", "success", `${json.imported ?? 0} dishes saved to your kitchen.`);
        await refresh();
      } else {
        setBanner({ tone: "error", text: json.message ?? "Import failed." });
      }
    } catch {
      setBanner({ tone: "error", text: "Network error while importing the menu." });
    } finally {
      setImportingId("");
    }
  }

  async function disconnect() {
    await fetch("/api/swiggy/disconnect", { method: "POST" });
    setResults(null);
    setImported("");
    setAddresses([]);
    setCart(null);
    setCheckoutOrder(null);
    setStoredOrders([]);
    await refresh();
    toast("Swiggy account disconnected", "info", "Your imported menus stay on your kitchens.");
  }

  async function searchDishes(e: React.FormEvent) {
    e.preventDefault();
    if (!orderRestaurant || !dishQuery.trim()) return;
    setDishesLoading(true);
    setDishesError("");
    setDishes(null);
    try {
      const res = await fetch("/api/swiggy/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: dishQuery.trim(),
          restaurantId: orderRestaurant.id,
          ...(addressId ? { addressId } : {}),
        }),
      });
      const json = (await res.json()) as { ok: boolean; items?: SwiggyMenuSearchItem[]; message?: string };
      if (json.ok) setDishes(json.items ?? []);
      else setDishesError(json.message ?? "Could not search the Swiggy menu.");
    } catch {
      setDishesError("Network error while searching the Swiggy menu.");
    } finally {
      setDishesLoading(false);
    }
  }

  async function cartRequest(body: Record<string, unknown>) {
    setCartBusy(true);
    try {
      const res = await fetch("/api/swiggy/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { ok: boolean; cart?: SwiggyCart; message?: string };
      if (json.ok && json.cart) {
        setCart(json.cart);
        setCoupons([]);
        setMethods(null);
        setSelectedMethodId("");
        setPayAmount(null);
        setCheckoutOrder(null);
        setPaymentStatus(null);
        setConfirmChecked(false);
        return true;
      }
      setBanner({ tone: "error", text: json.message ?? "Swiggy cart update failed." });
      return false;
    } catch {
      setBanner({ tone: "error", text: "Network error while updating the Swiggy cart." });
      return false;
    } finally {
      setCartBusy(false);
    }
  }

  async function addDish(item: SwiggyMenuSearchItem) {
    if (!orderRestaurant) return;
    if (item.inStock === false) {
      setBanner({ tone: "error", text: `${item.name} is out of stock on Swiggy right now.` });
      return;
    }
    const cartItem = defaultCartItem(item, 1);
    if (!cartItem) {
      setBanner({ tone: "error", text: "This dish is missing its Swiggy item id. Search again." });
      return;
    }
    await cartRequest({
      op: "update",
      restaurantId: orderRestaurant.id,
      restaurantName: orderRestaurant.name,
      addressId: addressId || undefined,
      items: [cartItem],
    });
  }

  async function flushCart() {
    await cartRequest({ op: "flush" });
  }

  async function fetchCoupons() {
    if (!orderRestaurant || !addressId) {
      setBanner({ tone: "error", text: "Choose a delivery address before loading coupons." });
      return;
    }
    const res = await fetch("/api/swiggy/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "fetch", restaurantId: orderRestaurant.id, addressId }),
    });
    const json = (await res.json()) as { ok: boolean; coupons?: { code: string; title?: string; subtitle?: string; applicable: boolean }[]; message?: string };
    if (json.ok) setCoupons(json.coupons ?? []);
    else setBanner({ tone: "error", text: json.message ?? "Could not fetch coupons." });
  }

  async function applyCoupon(code: string) {
    if (!addressId) return;
    const res = await fetch("/api/swiggy/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "apply", addressId, couponCode: code, ...(cart?.cartId ? { cartId: cart.cartId } : {}) }),
    });
    const json = (await res.json()) as { ok: boolean; cart?: SwiggyCart; message?: string };
    if (json.ok && json.cart) {
      setCart(json.cart);
      setCouponCode("");
      toast("Coupon response received", "info", json.cart.offers?.couponDiscount && json.cart.offers.couponDiscount > 0 ? `Coupon ${json.cart.offers.couponApplied} applied.` : "Swiggy did not apply a discount for this coupon.");
    } else {
      setBanner({ tone: "error", text: json.message ?? "Coupon could not be applied." });
    }
  }

  async function loadPaymentOptions() {
    if (!addressId) {
      setBanner({ tone: "error", text: "Choose a delivery address first." });
      return;
    }
    const res = await fetch("/api/swiggy/payment-options", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addressId }),
    });
    const json = (await res.json()) as { ok: boolean; methods?: PaymentMethodOption[]; paymentAmount?: string | null; message?: string };
    if (json.ok) {
      const usable = (json.methods ?? []).filter((m) => m.enabled !== false);
      setMethods(usable);
      setSelectedMethodId(usable[0]?.id ?? "");
      setPayAmount(json.paymentAmount ?? null);
    } else {
      setBanner({ tone: "error", text: json.message ?? "Could not load payment options." });
    }
  }

  async function placeOrder() {
    if (!confirmChecked) {
      setBanner({ tone: "error", text: "Tick the confirmation box to place the real Swiggy order." });
      return;
    }
    if (!addressId) {
      setBanner({ tone: "error", text: "Choose a delivery address first." });
      return;
    }
    const method = methods?.find((m) => m.id === selectedMethodId);
    if (!method) {
      setBanner({ tone: "error", text: "Load payment options and select one first." });
      return;
    }
    setPlacing(true);
    try {
      const res = await fetch("/api/swiggy/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "place",
          confirm: true,
          addressId,
          ...methodToPlaceArgs(method),
          ...(note.trim() ? { noteToRestaurant: note.trim() } : {}),
        }),
      });
      const json = (await res.json()) as { ok: boolean; order?: CheckoutOrder; message?: string };
      if (json.ok && json.order) {
        setCheckoutOrder(json.order);
        setPaymentStatus(null);
        setBanner({ tone: json.order.status === "PENDING_PAYMENT" ? "info" : "success", text: json.message ?? "Order request completed." });
        toast(json.order.status === "PENDING_PAYMENT" ? "Payment pending" : "Swiggy order placed", json.order.status === "PENDING_PAYMENT" ? "info" : "success", json.message);
        await loadOrders();
      } else {
        setBanner({ tone: "error", text: json.message ?? "Swiggy order failed." });
      }
    } catch {
      setBanner({ tone: "error", text: "Network error while placing the Swiggy order." });
    } finally {
      setPlacing(false);
    }
  }

  async function checkPaymentStatus() {
    if (!checkoutOrder?.paasId) return;
    const res = await fetch("/api/swiggy/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "status",
        paasId: checkoutOrder.paasId,
        orderId: checkoutOrder.swiggyOrderId,
        addressId: checkoutOrder.addressId,
      }),
    });
    const json = (await res.json()) as {
      ok: boolean;
      status?: string;
      confirmed?: boolean;
      terminal?: boolean;
      autoConfirmed?: boolean;
      message?: string;
    };
    if (json.ok) {
      setPaymentStatus({ status: json.status ?? "UNKNOWN", confirmed: Boolean(json.confirmed || json.autoConfirmed), terminal: Boolean(json.terminal), message: json.message });
      await loadOrders();
    } else {
      setBanner({ tone: "error", text: json.message ?? "Could not check payment status." });
    }
  }

  async function confirmPendingOrder() {
    if (!checkoutOrder) return;
    const res = await fetch("/api/swiggy/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "confirm",
        orderId: checkoutOrder.swiggyOrderId,
        addressId: checkoutOrder.addressId,
        lat: checkoutOrder.lat,
        lng: checkoutOrder.lng,
        ...(checkoutOrder.cartId ? { cartId: checkoutOrder.cartId } : {}),
      }),
    });
    const json = (await res.json()) as { ok: boolean; result?: string; message?: string };
    if (json.ok) {
      setBanner({ tone: json.result === "success" ? "success" : "info", text: json.message ?? "Order confirmation checked." });
      toast(json.result === "success" ? "Swiggy order placed" : "Order not confirmed yet", json.result === "success" ? "success" : "info", json.message);
      await loadOrders();
    } else {
      setBanner({ tone: "error", text: json.message ?? "Could not confirm the order." });
    }
  }

  async function trackOrders(orderId?: string) {
    const res = await fetch("/api/swiggy/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "track", ...(orderId ? { orderId } : {}) }),
    });
    const json = (await res.json()) as { ok: boolean; orders?: TrackedOrder[]; message?: string };
    if (json.ok) {
      setTracked(json.orders ?? []);
      if ((json.orders ?? []).length === 0) toast("No active Swiggy orders", "info", "Swiggy returned no active orders to track.");
    } else {
      setBanner({ tone: "error", text: json.message ?? "Could not track Swiggy orders." });
    }
  }

  const selectedMethod = methods?.find((m) => m.id === selectedMethodId);
  const cartItems = cart?.items ?? [];
  const toPay = cart?.pricing?.toPay;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Swiggy link"
        title="Connect Swiggy, import real menus and order through MCP"
        description="Your organiser account connects directly to the official Swiggy MCP servers with OAuth 2.1 + PKCE. Tokens stay encrypted on the server and never reach the browser."
        actions={<Badge tone={connected ? "positive" : "neutral"} dot>{connected ? "Swiggy connected" : "Not connected"}</Badge>}
      />

      {banner && (
        <div role="status" className={`rounded-[20px] border px-4 py-3 text-[12px] leading-relaxed ${banner.tone === "success" ? "border-positive/30 bg-positive-tint/50 text-ink-600" : banner.tone === "info" ? "border-warn/35 bg-warn-tint/50 text-ink-600" : "border-danger/30 bg-danger-tint/60 text-danger"}`}>
          {banner.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader eyebrow="Step 1 · Account" title={connected ? "Swiggy account connected" : "Connect your Swiggy account"} description="You authorise on Swiggy with your phone and OTP. FlexiFest never sees your Swiggy password." />
            <div className="space-y-3 px-5 py-4">
              {connected ? (
                <>
                  <p className="text-[12px] leading-relaxed text-ink-600">
                    Connected{state.meta.swiggy.userName ? ` as ${state.meta.swiggy.userName}` : ""} on {state.meta.swiggy.connectedAt ? new Date(state.meta.swiggy.connectedAt).toLocaleString("en-IN") : "this session"}.
                    Access tokens refresh automatically.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a href="/api/swiggy/connect" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line-strong bg-paper px-3.5 text-[13px] font-medium text-ink hover:bg-sand">
                      <RefreshCw className="size-4" /> Reconnect Swiggy
                    </a>
                    <Button variant="secondary" onClick={() => void disconnect()} icon={<Unplug className="size-4" />}>
                      Disconnect
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-[12px] leading-relaxed text-ink-600">
                    Authorise FlexiFest to call Swiggy MCP on your behalf. The organiser connects directly — there is no separate partner kitchen role.
                  </p>
                  <a href="/api/swiggy/connect" className="inline-flex h-10 items-center gap-2 rounded-full border border-orange bg-orange px-4 text-[13.5px] font-medium text-white hover:bg-orange-dark">
                    <Plug className="size-4" /> Connect Swiggy account
                  </a>
                  <p className="text-[10.5px] leading-relaxed text-muted">
                    Redirect URI used: <code className="font-mono">{typeof window !== "undefined" ? `${window.location.origin}/api/swiggy/callback` : ""}</code>. For production HTTPS, ask Swiggy Builders Club to allowlist this exact URI.
                  </p>
                </>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              eyebrow="Step 2 · Delivery address"
              title="Saved Swiggy addresses"
              description="Fetched with get_addresses. Menu search, cart, coupons and checkout all use the selected saved address."
              action={<Button size="sm" variant="secondary" loading={false} disabled={!connected} onClick={() => void loadAddresses()}>Refresh</Button>}
            />
            <div className="space-y-2 px-5 py-4">
              {!connected ? (
                <p className="text-[11.5px] text-muted">Connect Swiggy to load your saved delivery addresses.</p>
              ) : addressError ? (
                <p className="text-[11.5px] text-danger">{addressError}</p>
              ) : addresses.length === 0 ? (
                <p className="text-[11.5px] text-muted">No saved Swiggy addresses were returned. Add an address in the Swiggy app, then refresh.</p>
              ) : (
                <select value={addressId} onChange={(e) => setAddressId(e.target.value)} className={inputClass} aria-label="Swiggy delivery address">
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {[a.label, a.address].filter(Boolean).join(" — ") || a.id}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader eyebrow="Step 3 · Search & import" title="Find a restaurant on Swiggy" description="Search real restaurants near your address. Import its live menu (with prices) to use as your event kitchen." />
            <form onSubmit={search} className="space-y-3 px-5 py-4">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[200px] flex-1">
                  <Field label="Search Swiggy">
                    <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="biryani, thali, restaurant name" disabled={!connected} />
                  </Field>
                </div>
                <Button type="submit" loading={searching} disabled={!connected || !query.trim()} icon={<Search className="size-4" />}>
                  Search
                </Button>
              </div>
              {!connected && <p className="text-[11px] text-muted">Connect your Swiggy account first.</p>}
            </form>
            <div className="border-t border-line">
              {results === null ? (
                <p className="px-5 py-6 text-center text-[12px] text-muted">Search results from Swiggy appear here.</p>
              ) : results.length === 0 ? (
                <p className="px-5 py-6 text-center text-[12px] text-muted">No restaurants matched. Try a dish name or a landmark near campus.</p>
              ) : (
                <div className="max-h-[360px] divide-y divide-line overflow-y-auto">
                  {results.map((r, i) => (
                    <div key={r.restaurantId ?? i} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[12.5px] font-semibold text-ink">{r.name}</p>
                          {r.availabilityStatus && <Badge tone={r.availabilityStatus === "OPEN" ? "positive" : "neutral"}>{r.availabilityStatus}</Badge>}
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {[r.cuisine, r.area, r.distanceKm !== undefined ? `${r.distanceKm} km` : null].filter(Boolean).join(" · ") || "Swiggy restaurant"}
                        </p>
                        {r.rating !== undefined && (
                          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-600"><Star className="size-3 fill-warn text-warn" /> {r.rating}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {r.restaurantId && (
                          <Button size="sm" variant="secondary" onClick={() => { setOrderRestaurant({ id: r.restaurantId!, name: r.name }); setDishes(null); setDishesError(""); setCart(null); }}>
                            Order on Swiggy
                          </Button>
                        )}
                        <Button size="sm" loading={importingId === r.restaurantId} onClick={() => void importMenu(r)} icon={<ExternalLink className="size-3.5" />}>
                          Import menu
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader
              eyebrow="Imported kitchens"
              title={kitchen?.name ?? "No kitchen imported yet"}
              description="Dishes imported from Swiggy become your kitchen and menu options when creating events."
              action={<Badge tone={menu.length ? "positive" : "neutral"} dot>{menu.length} dish{menu.length === 1 ? "" : "es"}</Badge>}
            />
            {imported && <p className="border-b border-line bg-positive-tint/40 px-5 py-2.5 text-[11.5px] text-ink-600">{imported}</p>}
            {state.restaurants.length === 0 || menu.length === 0 ? (
              <EmptyState
                icon={<Plug className="size-4" />}
                title="No menu imported yet"
                description={connected ? "Search for a restaurant on Swiggy, then choose Import menu. You can also order directly from the restaurant without importing." : "Connect your Swiggy account, then search for a restaurant and import its menu."}
              />
            ) : (
              <div className="max-h-[220px] divide-y divide-line overflow-y-auto">
                {menu.map((m) => (
                  <div key={m.name} className="flex items-center justify-between gap-2 px-5 py-2.5">
                    <p className="text-[12.5px] text-ink">{m.name}</p>
                    <div className="flex items-center gap-2">
                      {typeof m.price === "number" && <span className="num text-[11.5px] text-ink-600">₹{m.price}</span>}
                      <Badge tone={m.type === "Veg" ? "positive" : "danger"}>{m.type}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              eyebrow="Step 4 · Live capabilities"
              title="MCP tools available to this account"
              description="Discovered from the connected Swiggy server with tools/list. FlexiFest only calls tools that are actually listed."
              action={
                <Button size="sm" variant="secondary" loading={toolsLoading} disabled={!connected} onClick={() => void loadTools(true)} icon={<RefreshCw className="size-3.5" />}>
                  Refresh
                </Button>
              }
            />
            <div className="px-5 py-4">
              {!connected ? (
                <p className="text-[11.5px] text-muted">Connect your Swiggy account to discover its live MCP tools.</p>
              ) : toolsError ? (
                <p className="text-[11.5px] text-danger">{toolsError}</p>
              ) : tools === null ? (
                <p className="text-[11.5px] text-muted">Loading tools…</p>
              ) : tools.length === 0 ? (
                <p className="text-[11.5px] text-muted">The server returned no tools for this account.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {tools.map((t) => (
                    <Badge key={t.name} tone="orange">{t.name}</Badge>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader
          eyebrow="Step 5 · Real Swiggy ordering (MCP)"
          title={orderRestaurant ? `Order from ${orderRestaurant.name}` : "Order food on Swiggy"}
          description="Live cart, cashback/coupons, payment options, place_food_order and tracking — all executed by the organiser's connected Swiggy account. Real money may be charged by Swiggy."
          action={orderRestaurant ? <Badge tone="orange">Selected restaurant</Badge> : undefined}
        />
        <div className="space-y-4 px-5 py-4">
          {!connected ? (
            <p className="text-[11.5px] text-muted">Connect Swiggy above to start a real order.</p>
          ) : !orderRestaurant ? (
            <p className="text-[11.5px] text-muted">Search a restaurant above and click <span className="font-semibold text-ink">Order on Swiggy</span> to build a cart.</p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1fr]">
                <div className="space-y-3">
                  <form onSubmit={searchDishes} className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[180px] flex-1">
                      <Field label={`Search dishes at ${orderRestaurant.name}`} hint="Uses search_menu (scoped to this restaurant)">
                        <Input value={dishQuery} onChange={(e) => setDishQuery(e.target.value)} placeholder="paneer, biryani, thali" />
                      </Field>
                    </div>
                    <Button type="submit" loading={dishesLoading} disabled={!dishQuery.trim()} icon={<Search className="size-4" />}>
                      Find dishes
                    </Button>
                  </form>
                  {dishesError && <p className="text-[11.5px] text-danger">{dishesError}</p>}
                  <div className="max-h-[300px] divide-y divide-line overflow-y-auto rounded-[16px] border border-line">
                    {dishes === null ? (
                      <p className="px-4 py-6 text-center text-[11.5px] text-muted">Search for a dish to load its live Swiggy item id, variants and availability.</p>
                    ) : dishes.length === 0 ? (
                      <p className="px-4 py-6 text-center text-[11.5px] text-muted">No dishes matched at this restaurant.</p>
                    ) : (
                      dishes.map((d) => {
                        const other = d.restaurantId && d.restaurantId !== orderRestaurant.id;
                        return (
                          <div key={d.menuItemId} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                            <div className="min-w-0">
                              <p className="text-[12.5px] font-medium text-ink">{d.name} {d.isVeg && <span className="ml-1 rounded border border-positive/40 px-1 font-mono text-[8.5px] text-positive">VEG</span>}</p>
                              <p className="num mt-0.5 text-[11px] text-muted">
                                {d.price !== undefined ? `₹${d.price}` : "Price on Swiggy"} {d.hasVariants ? "· variants auto-selected" : ""} {d.hasAddons ? "· add-ons available in Swiggy app" : ""} {other ? `· from ${d.restaurantName ?? d.restaurantId}` : ""}
                              </p>
                            </div>
                            <Button size="sm" variant="secondary" loading={cartBusy} disabled={d.inStock === false || Boolean(other)} onClick={() => void addDish(d)}>
                              {d.inStock === false ? "Out of stock" : "Add"}
                            </Button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="rounded-[16px] border border-line bg-sand/40 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink"><ShoppingCart className="size-4" /> Live Swiggy cart</p>
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="secondary" loading={cartBusy} onClick={() => void fetchCart()}>Refresh</Button>
                        <Button size="sm" variant="ghost" loading={cartBusy} onClick={() => void flushCart()} icon={<Trash2 className="size-3.5" />}>Clear</Button>
                      </div>
                    </div>
                    {cartItems.length === 0 ? (
                      <p className="mt-3 text-[11.5px] text-muted">Cart is empty. Add a dish from the left.</p>
                    ) : (
                      <>
                        <div className="mt-3 space-y-1.5">
                          {cartItems.map((it, i) => (
                            <div key={`${it.menuItemId ?? i}-${i}`} className="flex items-center justify-between gap-2 text-[11.5px]">
                              <span className="min-w-0 truncate text-ink-600">{it.quantity ?? 1} × {it.name ?? "Dish"}</span>
                              <span className="num shrink-0">{it.finalPrice !== undefined ? `₹${it.finalPrice}` : it.total !== undefined ? `₹${it.total}` : it.subtotal !== undefined ? `₹${it.subtotal}` : ""}</span>
                            </div>
                          ))}
                        </div>
                        <div className="mt-3 space-y-1 border-t border-line pt-2.5 text-[11.5px]">
                          {cart?.pricing?.itemTotal !== undefined && <div className="flex justify-between"><span className="text-muted">Item total</span><span className="num">₹{cart.pricing.itemTotal}</span></div>}
                          {cart?.pricing?.deliveryCharge !== undefined && <div className="flex justify-between"><span className="text-muted">Delivery</span><span className="num">₹{cart.pricing.deliveryCharge}</span></div>}
                          {cart?.pricing?.taxes !== undefined && <div className="flex justify-between"><span className="text-muted">Taxes & charges</span><span className="num">₹{cart.pricing.taxes}</span></div>}
                          {cart?.offers?.couponDiscount !== undefined && cart.offers.couponDiscount > 0 && (
                            <div className="flex justify-between text-positive"><span>Coupon {cart.offers.couponApplied}</span><span className="num">−₹{cart.offers.couponDiscount}</span></div>
                          )}
                          <div className="flex justify-between border-t border-line pt-2 text-[13px] font-semibold"><span>To pay</span><span className="num">{toPay !== undefined ? `₹${toPay}` : "—"}</span></div>
                        </div>
                      </>
                    )}
                  </div>

                  {cartItems.length > 0 && (
                    <>
                      <div className="rounded-[16px] border border-line p-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button size="sm" variant="secondary" disabled={!addressId} onClick={() => void fetchCoupons()}>Fetch coupons</Button>
                          <Input value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder="Coupon code" className="h-8 min-w-[130px] flex-1 font-mono uppercase" />
                          <Button size="sm" variant="secondary" disabled={!couponCode.trim() || !addressId} onClick={() => void applyCoupon(couponCode.trim())}>Apply</Button>
                        </div>
                        {coupons.length > 0 && (
                          <div className="mt-2.5 space-y-1.5">
                            {coupons.map((c) => (
                              <div key={c.code} className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                                <span className="text-ink-600"><span className="font-mono font-semibold">{c.code}</span> {c.title ? `· ${c.title}` : ""} {c.applicable ? "" : "· not applicable"}</span>
                                <Button size="sm" variant="ghost" disabled={!c.applicable} onClick={() => void applyCoupon(c.code)}>Apply</Button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="rounded-[16px] border border-line p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[12.5px] font-semibold text-ink">Payment options (live)</p>
                          <Button size="sm" variant="secondary" disabled={!addressId} onClick={() => void loadPaymentOptions()}>Load payment options</Button>
                        </div>
                        {methods === null ? (
                          <p className="mt-2 text-[11px] text-muted">Load the payment methods Swiggy currently offers for this cart and address.</p>
                        ) : methods.length === 0 ? (
                          <p className="mt-2 text-[11px] text-muted">Swiggy returned no enabled payment methods for this cart.</p>
                        ) : (
                          <div className="mt-2.5 space-y-1.5">
                            {methods.map((m) => (
                              <label key={m.id} className="flex items-center gap-2 text-[11.5px] text-ink-600">
                                <input type="radio" name="swiggy-pay" checked={selectedMethodId === m.id} onChange={() => setSelectedMethodId(m.id)} />
                                {m.displayName || m.id} <span className="font-mono text-[10px] text-muted">{m.id}</span>
                              </label>
                            ))}
                            {payAmount && <p className="text-[11px] text-muted">Swiggy payment amount: {payAmount}</p>}
                          </div>
                        )}
                        <div className="mt-3">
                          <Field label="Note to restaurant (optional)">
                            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Less spicy, no onion…" />
                          </Field>
                        </div>
                        <label className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-ink-600">
                          <input type="checkbox" checked={confirmChecked} onChange={(e) => setConfirmChecked(e.target.checked)} className="mt-0.5" />
                          I confirm this is a real Swiggy order for {orderRestaurant.name} delivered to the selected address, and Swiggy may charge my selected payment method. I have reviewed the cart total{toPay !== undefined ? ` of ₹${toPay}` : ""}.
                        </label>
                        <Button className="mt-3 w-full" loading={placing} disabled={!confirmChecked || !selectedMethod} onClick={() => void placeOrder()} icon={<ExternalLink className="size-4" />}>
                          Place real Swiggy order
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {checkoutOrder && (
                <div className="rounded-[16px] border border-orange/35 bg-orange-tint/30 p-3.5 text-[11.5px] leading-relaxed text-ink-600">
                  <p className="text-[12.5px] font-semibold text-ink">
                    {checkoutOrder.status === "PENDING_PAYMENT" ? "Payment pending — order NOT placed yet" : "Swiggy order confirmed"}
                  </p>
                  <p className="num mt-1">Order id {checkoutOrder.swiggyOrderId || "—"} · status {checkoutOrder.status} {checkoutOrder.totalAmount !== null && checkoutOrder.totalAmount !== undefined ? `· ₹${checkoutOrder.totalAmount}` : ""}</p>
                  {checkoutOrder.status === "PENDING_PAYMENT" && (
                    <>
                      <p className="mt-1.5">Complete the payment in your UPI app. Only after payment succeeds and is confirmed does Swiggy treat the order as placed.</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {checkoutOrder.upiIntentUrl && (
                          <a href={checkoutOrder.upiIntentUrl} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-orange bg-orange px-3.5 text-[12px] font-semibold text-white hover:bg-orange-dark">
                            Open UPI payment link
                          </a>
                        )}
                        {checkoutOrder.bridgeUrl && (
                          <a href={checkoutOrder.bridgeUrl} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-full border border-line-strong bg-paper px-3.5 text-[12px] font-medium text-ink hover:bg-sand">
                            Open payment bridge
                          </a>
                        )}
                        <Button size="sm" variant="secondary" onClick={() => void checkPaymentStatus()}>Check payment status</Button>
                        {paymentStatus?.confirmed && <Button size="sm" onClick={() => void confirmPendingOrder()}>Confirm order</Button>}
                      </div>
                    </>
                  )}
                  {paymentStatus && (
                    <p className="mt-2">
                      Payment status: <span className="num font-semibold text-ink">{paymentStatus.status}</span>
                      {paymentStatus.terminal ? " (terminal)" : " (not terminal)"}
                      {paymentStatus.confirmed ? " · confirmed" : ""}
                      {paymentStatus.message ? ` · ${paymentStatus.message}` : ""}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader
            eyebrow="Order history"
            title="Swiggy orders placed from this account"
            description="Stored in MongoDB for traceability. Status is taken from Swiggy responses, never guessed."
            action={<Button size="sm" variant="secondary" disabled={!connected} onClick={() => void loadOrders()}>Refresh</Button>}
          />
          {storedOrders.length === 0 ? (
            <EmptyState icon={<ShoppingCart className="size-4" />} title="No Swiggy orders yet" description="Real orders placed above appear here with their Swiggy order id and status." />
          ) : (
            <div className="max-h-[300px] divide-y divide-line overflow-y-auto">
              {storedOrders.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[11.5px]">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{o.restaurantName ?? "Swiggy order"} <span className="num text-muted">· {o.swiggyOrderId || "—"}</span></p>
                    <p className="mt-0.5 text-[10.5px] text-muted">{new Date(o.placedAt).toLocaleString("en-IN")} · {o.items ? `${Array.isArray(o.items) ? o.items.length : 0} item(s)` : ""}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={o.status === "PLACED" ? "positive" : o.status === "PAYMENT_FAILED" ? "danger" : "warn"}>{o.status}</Badge>
                    {o.totalAmount !== null && o.totalAmount !== undefined && <span className="num font-semibold">₹{o.totalAmount}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            eyebrow="Tracking"
            title="Track active Swiggy orders"
            description="Calls track_food_order for your connected Swiggy account and shows live status and ETA returned by Swiggy."
            action={<Button size="sm" variant="secondary" disabled={!connected} onClick={() => void trackOrders()}>Track orders</Button>}
          />
          {tracked.length === 0 ? (
            <p className="px-5 py-6 text-center text-[11.5px] text-muted">Click Track orders to fetch live delivery status from Swiggy.</p>
          ) : (
            <div className="divide-y divide-line">
              {tracked.map((t) => (
                <div key={t.orderId} className="px-5 py-3 text-[11.5px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-ink">{t.title || "Swiggy order"} <span className="num text-muted">· {t.orderId}</span></p>
                    <Badge tone="orange">{t.orderStatus}</Badge>
                  </div>
                  <p className="mt-0.5 text-muted">{t.subtitle}{t.etaText ? ` · ETA ${t.etaText}` : ""}{t.progressPercentage ? ` · ${t.progressPercentage}%` : ""}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader eyebrow="How it works" title="Swiggy MCP details" />
        <div className="space-y-2 px-5 py-4 text-[11.5px] leading-relaxed text-ink-600">
          <p><span className="font-semibold">OAuth 2.1 + PKCE</span> with dynamic client registration. Access and refresh tokens are encrypted with AES-256-GCM in MongoDB, scoped to your organiser account.</p>
          <p><span className="font-semibold">Tool discovery</span>: tools/list is verified before each call. Unsupported tools are never invoked; the tools badge list above is what Swiggy actually exposed.</p>
          <p><span className="font-semibold">Ordering tools</span>: get_addresses, search_restaurants, get_restaurant_menu, search_menu, update_food_cart, get_food_cart, flush_food_cart, fetch_food_coupons, apply_food_coupon, get_payment_options, place_food_order, check_payment_status, confirm_order, track_food_order.</p>
          <p><span className="font-semibold">What is real vs FlexiFest-owned</span>: Swiggy search, menus, cart, coupons, payment options, order placement and tracking are real Swiggy MCP calls made by your account. Event bookings, check-ins, surplus offers, student sandbox checkout and event-bill payments are FlexiFest flows stored in MongoDB, not Swiggy orders.</p>
          <p className="text-muted">Swiggy MCP is streamable HTTP JSON-RPC. Localhost works without production allowlisting; production needs an allowlisted HTTPS redirect URI from Swiggy Builders Club.</p>
        </div>
      </Card>
    </div>
  );

  async function fetchCart() {
    setCartBusy(true);
    try {
      const res = await fetch("/api/swiggy/cart", { cache: "no-store" });
      const json = (await res.json()) as { ok: boolean; cart?: SwiggyCart; message?: string };
      if (json.ok && json.cart) setCart(json.cart);
      else setBanner({ tone: "error", text: json.message ?? "Could not load the Swiggy cart." });
    } catch {
      setBanner({ tone: "error", text: "Network error while loading the Swiggy cart." });
    } finally {
      setCartBusy(false);
    }
  }
}
