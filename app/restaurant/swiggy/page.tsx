"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Plug, RefreshCw, Search, Star, Unplug } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input } from "@/components/real/ui";
import { PageHeader } from "@/components/real/shared";
import { useReal } from "@/lib/real/store";
import type { SwiggyRestaurant } from "@/lib/real/types";

export default function RestaurantSwiggyPage() {
  const { state, loading, refresh, toast } = useReal();
  const [banner, setBanner] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [query, setQuery] = useState("");
  const [lat, setLat] = useState("30.5126");
  const [lng, setLng] = useState("76.659");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SwiggyRestaurant[] | null>(null);
  const [importingId, setImportingId] = useState("");
  const [imported, setImported] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("swiggy") === "connected") {
      setBanner({ tone: "success", text: "Swiggy account connected. Search for your kitchen and import its live menu." });
      window.history.replaceState({}, "", "/restaurant/swiggy");
    } else if (params.get("swiggy_error")) {
      setBanner({ tone: "error", text: params.get("swiggy_error") || "Swiggy connection failed." });
      window.history.replaceState({}, "", "/restaurant/swiggy");
    }
  }, []);

  if (loading || !state) return <div className="py-20 text-center text-[12.5px] text-muted">Loading Swiggy link…</div>;
  const restaurant = state.restaurants.find((r) => r.id === state.currentRestaurantId);
  const connected = state.meta.swiggy.connected;
  const menu = restaurant?.menu ?? [];

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setResults(null);
    try {
      const res = await fetch("/api/swiggy/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: query.trim(), lat: Number(lat), lng: Number(lng) }),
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
        body: JSON.stringify({ restaurantId: r.restaurantId, name: r.name, lat: Number(lat), lng: Number(lng) }),
      });
      const json = (await res.json()) as { ok: boolean; imported?: number; message?: string };
      if (json.ok) {
        setImported(`${json.imported ?? 0} dishes imported from ${r.name}. Organisers can now choose them for events.`);
        toast("Menu imported from Swiggy", "success", `${json.imported ?? 0} dishes saved to your kitchen profile.`);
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
    await refresh();
    toast("Swiggy account disconnected", "info", "Your imported menu stays on your kitchen profile.");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Swiggy link"
        title="Connect Swiggy and import your live menu"
        description="Uses the official Swiggy MCP servers with OAuth 2.1 + PKCE. Tokens stay on the server and never reach the browser."
        actions={<Badge tone={connected ? "positive" : "neutral"} dot>{connected ? "Swiggy connected" : "Not connected"}</Badge>}
      />

      {banner && (
        <div role="status" className={`rounded-[20px] border px-4 py-3 text-[12px] leading-relaxed ${banner.tone === "success" ? "border-positive/30 bg-positive-tint/50 text-ink-600" : "border-danger/30 bg-danger-tint/60 text-danger"}`}>
          {banner.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader eyebrow="Step 1 · Account" title={connected ? "Swiggy account connected" : "Connect your Swiggy account"} description="You authorise on Swiggy with your phone and OTP. We never see your Swiggy password." />
            <div className="space-y-3 px-5 py-4">
              {connected ? (
                <>
                  <p className="text-[12px] leading-relaxed text-ink-600">
                    Connected{state.meta.swiggy.userName ? ` as ${state.meta.swiggy.userName}` : ""} on {state.meta.swiggy.connectedAt ? new Date(state.meta.swiggy.connectedAt).toLocaleString("en-IN") : "this session"}.
                    Access tokens last 5 days and refresh automatically.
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
                    Authorise FlexiFest to call Swiggy MCP on your behalf. We only call the menu and restaurant tools for import. Works on localhost without production approval.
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
            <CardHeader eyebrow="Step 2 · Search" title="Find your kitchen on Swiggy" description="Search by kitchen name or a signature dish near your campus. We call Swiggy Food MCP search_restaurants." />
            <form onSubmit={search} className="space-y-3 px-5 py-4">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[200px] flex-1">
                  <Field label="Search Swiggy">
                    <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="biryani, thali, Campus Kitchen" disabled={!connected} />
                  </Field>
                </div>
                <div className="w-[100px]">
                  <Field label="Latitude">
                    <Input value={lat} onChange={(e) => setLat(e.target.value)} disabled={!connected} />
                  </Field>
                </div>
                <div className="w-[100px]">
                  <Field label="Longitude">
                    <Input value={lng} onChange={(e) => setLng(e.target.value)} disabled={!connected} />
                  </Field>
                </div>
                <Button type="submit" loading={searching} disabled={!connected || !query.trim()} icon={<Search className="size-4" />}>
                  Search
                </Button>
              </div>
              {!connected && <p className="text-[11px] text-muted">Connect your Swiggy account first. Swiggy MCP calls need your authorisation.</p>}
            </form>

            <div className="border-t border-line">
              {results === null ? (
                <p className="px-5 py-6 text-center text-[12px] text-muted">Search results from Swiggy appear here.</p>
              ) : results.length === 0 ? (
                <p className="px-5 py-6 text-center text-[12px] text-muted">No restaurants matched. Try a dish name like “thali” or a landmark near campus.</p>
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
                      <Button size="sm" loading={importingId === r.restaurantId} onClick={() => void importMenu(r)} icon={<ExternalLink className="size-3.5" />}>
                        Import menu
                      </Button>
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
              eyebrow="Step 3 · Imported menu"
              title={restaurant?.name ?? "Your kitchen"}
              description="Dishes imported from Swiggy appear here and become selectable menu items for events."
              action={<Badge tone={menu.length ? "positive" : "neutral"} dot>{menu.length} dish{menu.length === 1 ? "" : "es"}</Badge>}
            />
            {imported && (
              <p className="border-b border-line bg-positive-tint/40 px-5 py-2.5 text-[11.5px] text-ink-600">{imported}</p>
            )}
            {menu.length === 0 ? (
              <EmptyState
                icon={<Plug className="size-4" />}
                title="No menu imported yet"
                description={connected ? "Search for your kitchen on Swiggy, then choose Import menu." : "Connect your Swiggy account, then search for your kitchen and import its menu."}
              />
            ) : (
              <div className="max-h-[420px] divide-y divide-line overflow-y-auto">
                {menu.map((m) => (
                  <div key={m.name} className="flex items-center justify-between gap-2 px-5 py-2.5">
                    <p className="text-[12.5px] text-ink">{m.name}</p>
                    <Badge tone={m.type === "Veg" ? "positive" : "danger"}>{m.type}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader eyebrow="How it works" title="Swiggy MCP details" />
            <div className="space-y-2 px-5 py-4 text-[11.5px] leading-relaxed text-ink-600">
              <p><span className="font-semibold">OAuth 2.1 + PKCE</span> with dynamic client registration. We store the access and refresh tokens in MongoDB, scoped to your account.</p>
              <p><span className="font-semibold">Tools used</span>: get_addresses, search_restaurants and get_restaurant_menu on the Swiggy Food MCP server (mcp.swiggy.com/food).</p>
              <p><span className="font-semibold">Why only menu import?</span> You said students must never order or pay. Swiggy is used to bring the partner kitchen&apos;s real restaurant and menu data into FlexiFest.</p>
              <p className="text-muted">Swiggy connectors are streamable HTTP JSON-RPC. Calls made on localhost work without production allowlisting; production needs an allowlisted HTTPS redirect URI from Swiggy Builders Club.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
