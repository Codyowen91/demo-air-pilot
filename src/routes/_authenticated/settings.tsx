import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Card, SectionLabel, PageHeader } from "@/components/ops";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useBusiness } from "@/hooks/use-business";
import { rulesQuery, servicesQuery } from "@/lib/business-data";
import type { Json } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — AI Business Command Center" },
      { name: "description", content: "Configure Demo Air HVAC business info, service area, services, pricing, hours, and emergency rules." },
      { property: "og:title", content: "Settings — AI Business Command Center" },
      { property: "og:description", content: "Configure Demo Air HVAC business info, service area, services, pricing, hours, and emergency rules." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const inputCls =
  "mt-1 w-full rounded-md bg-paper px-3 py-2 text-sm border border-line outline-none transition-shadow duration-200 focus:ring-2 focus:ring-brand";
const smallBtn =
  "inline-flex min-h-10 items-center justify-center rounded-md bg-ink px-4 text-sm font-semibold text-paper transition-colors hover:bg-ink/85 disabled:opacity-50";
const ghostBtn = "inline-flex min-h-10 items-center justify-center rounded-md border border-line bg-card px-3 text-sm font-semibold transition-colors hover:bg-paper";
const saveBtn =
  "inline-flex min-h-10 items-center justify-center rounded-md bg-brand px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-brand-deep disabled:opacity-50";

const SECTIONS = [["business", "Business"], ["service-area", "Service area"], ["services", "Services"], ["hours", "Hours"], ["emergency", "Emergency rules"], ["ai", "AI receptionist"], ["testing", "Testing"]] as const;

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
type Hour = { day: string; closed: boolean; open: string; close: string };

function normalizeHours(raw: unknown): Hour[] {
  const arr = Array.isArray(raw) ? (raw as Array<{ day?: unknown; open?: unknown; close?: unknown; closed?: unknown }>) : [];
  return DAYS.map((day) => {
    const h = arr.find((x) => x.day === day);
    if (h && typeof h.open === "string") return { day, closed: !!h.closed, open: h.open, close: String(h.close ?? "17:00") };
    return { day, closed: true, open: "09:00", close: "17:00" };
  });
}

function Label({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{children}</span>;
}

function Status({ s }: { s: string | null }) {
  if (!s) return null;
  const ok = s === "Saved";
  return <span className={`font-mono text-xs ${ok ? "text-emerald" : "text-muted-foreground"}`}>{ok ? "✓ Saved" : s}</span>;
}

function useStatus() {
  const [s, set] = useState<string | null>(null);
  return [s, set] as const;
}

function SettingsPage() {
  return (
    <AppShell>
      <PageHeader eyebrow={<>Configuration</>} title={<>Settings</>} description={<>What the AI receptionist knows about your business</>} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="lg:sticky lg:top-8 lg:self-start">
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-0.5">
            {SECTIONS.map(([id, label]) => (
              <li key={id}><a href={`#${id}`} className="inline-flex min-h-10 items-center rounded-md border border-line bg-card px-3 text-sm font-medium text-ink/80 transition-colors hover:text-ink lg:w-full lg:border-transparent lg:bg-transparent lg:hover:bg-card">{label}</a></li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 space-y-6">
          <section id="business" className="scroll-mt-24"><BusinessInfo /></section>
          <section id="service-area" className="scroll-mt-24"><ServiceArea /></section>
          <section id="services" className="scroll-mt-24"><Services /></section>
          <section id="hours" className="scroll-mt-24"><Hours /></section>
          <section id="emergency" className="scroll-mt-24"><EmergencyRules /></section>
          <section id="ai" className="scroll-mt-24">
            <Card>
              <SectionLabel>AI receptionist</SectionLabel>
              <p className="text-sm text-muted-foreground">Text-only simulation. The AI only rewords what the rules engine decided from the settings above.</p>
              <Link to="/simulator" className={`${ghostBtn} mt-4`}>Open AI receptionist simulator →</Link>
            </Card>
          </section>
          <section id="testing" className="scroll-mt-24">
            <Card>
              <SectionLabel>Testing</SectionLabel>
              <p className="text-sm text-muted-foreground">Run the rules engine and staff review test suites, or the simulator scenarios.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/rules-tests" className={ghostBtn}>Rules engine & staff review tests →</Link>
                <Link to="/simulator" className={ghostBtn}>Simulator scenarios →</Link>
              </div>
            </Card>
          </section>
        </div>
      </div>
    </AppShell>
  );
}

function useRefreshBusiness() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["business"] });
}

async function updateBusiness(id: string, patch: Record<string, unknown>) {
  const { data, error } = await supabase
    .from("businesses")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) return error.message;
  if (!data?.length) return "Only the owner can change these settings.";
  return null;
}

function BusinessInfo() {
  const b = useBusiness();
  const refresh = useRefreshBusiness();
  const [status, setStatus] = useStatus();
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const g = (k: string) => String(f.get(k) ?? "").trim();
    const name = g("name");
    if (!name) return setStatus("Business name is required.");
    const zip = g("zip");
    if (zip && !/^\d{5}$/.test(zip)) return setStatus("ZIP must be 5 digits.");
    setStatus("Saving…");
    const err = await updateBusiness(b.id, {
      name, phone: g("phone"), email: g("email"), address: g("address"), zip: zip || null, description: g("description") || null,
    });
    if (err) return setStatus(err);
    await refresh();
    setStatus("Saved");
  }
  const fields: Array<[string, string, string | null]> = [
    ["name", "Business name", b.name], ["phone", "Phone", b.phone], ["email", "Email", b.email],
    ["address", "Address", b.address], ["zip", "Business ZIP", b.zip],
  ];
  return (
    <Card>
      <form onSubmit={save} onChange={() => setStatus(null)}>
        <SectionLabel>Business information</SectionLabel>
        <div className="space-y-3">
          {fields.map(([n, l, v]) => (
            <label key={n} className="block"><Label>{l}</Label><input name={n} defaultValue={v ?? ""} className={inputCls} /></label>
          ))}
          <label className="block"><Label>Description</Label>
            <textarea name="description" rows={3} defaultValue={b.description ?? ""} className={inputCls} />
          </label>
        </div>
        <div className="mt-4 flex items-center justify-end gap-3">
          <Status s={status} />
          <button type="submit" className={saveBtn}>Save business info</button>
        </div>
      </form>
    </Card>
  );
}

function ServiceArea() {
  const b = useBusiness();
  const refresh = useRefreshBusiness();
  const [zips, setZips] = useState<string[]>(b.service_area_zips);
  const [input, setInput] = useState("");
  const [status, setStatus] = useStatus();
  const dirty = zips.join() !== b.service_area_zips.join();
  function add() {
    const z = input.trim();
    if (!/^\d{5}$/.test(z)) return setStatus("Enter a 5-digit ZIP.");
    if (zips.includes(z)) return setStatus(`${z} is already in the list.`);
    setZips([...zips, z].sort());
    setInput("");
    setStatus("Unsaved changes");
  }
  async function save() {
    setStatus("Saving…");
    const err = await updateBusiness(b.id, { service_area_zips: zips });
    if (err) return setStatus(err);
    await refresh();
    setStatus("Saved");
  }
  return (
    <Card>
      <SectionLabel>Service area (ZIP codes)</SectionLabel>
      <div className="flex flex-wrap gap-2">
        {zips.map((zip) => (
          <span key={zip} className="inline-flex items-center gap-1.5 rounded-md bg-paper py-1.5 pl-3 pr-1.5 font-mono text-xs border border-line">
            {zip}
            <button type="button" aria-label={`Remove ${zip}`} onClick={() => { setZips(zips.filter((x) => x !== zip)); setStatus("Unsaved changes"); }}
              className="-my-2 -mr-2 grid size-9 place-items-center rounded-full text-base text-muted-foreground hover:bg-tomato/15 hover:text-tomato">×</button>
          </span>
        ))}
        {zips.length === 0 && <p className="text-sm text-muted-foreground">No ZIP codes yet.</p>}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          inputMode="numeric" maxLength={5} placeholder="ZIP" aria-label="New ZIP code" className={`${inputCls} mt-0 w-28 font-mono`} />
        <button type="button" onClick={add} className={smallBtn}>+ Add ZIP</button>
      </div>
      <div className="mt-4 flex items-center justify-end gap-3">
        <Status s={status} />
        <button type="button" disabled={!dirty} onClick={save} className={saveBtn}>Save service area</button>
      </div>
    </Card>
  );
}

type ServiceRow = { id: string; name: string; description: string | null; price_label: string; requires_quote: boolean; duration_minutes: number | null; is_active: boolean; sort_order: number };

function Services() {
  const b = useBusiness();
  const qc = useQueryClient();
  const { data: services } = useSuspenseQuery(servicesQuery(b.id));
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [status, setStatus] = useStatus();
  const refresh = () => qc.invalidateQueries({ queryKey: ["services", b.id] });

  async function toggle(s: ServiceRow) {
    setStatus("Saving…");
    const { data, error } = await supabase.from("services").update({ is_active: !s.is_active }).eq("id", s.id).select("id");
    if (error || !data?.length) return setStatus(error?.message ?? "Only the owner can change services.");
    await refresh();
    setStatus("Saved");
  }
  async function submit(e: React.FormEvent<HTMLFormElement>, s: ServiceRow | null) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const price = String(f.get("price") ?? "").trim();
    const dur = String(f.get("duration") ?? "").trim();
    if (!name) return setStatus("Service name is required.");
    if (!price) return setStatus("Price or price range is required.");
    if (dur && (!/^\d+$/.test(dur) || Number(dur) <= 0)) return setStatus("Duration must be a whole number of minutes.");
    const row = {
      name, price_label: price, description: String(f.get("description") ?? "").trim() || null,
      requires_quote: f.get("quote") === "on", duration_minutes: dur ? Number(dur) : null,
    };
    setStatus("Saving…");
    const res = s
      ? await supabase.from("services").update(row).eq("id", s.id).select("id")
      : await supabase.from("services").insert({ ...row, business_id: b.id, sort_order: (services.at(-1)?.sort_order ?? 0) + 1 }).select("id");
    if (res.error || !res.data?.length) return setStatus(res.error?.message ?? "Only the owner can change services.");
    await refresh();
    setEditing(null);
    setStatus("Saved");
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <SectionLabel>Services & approved pricing</SectionLabel>
        <div className="flex items-center gap-3"><Status s={status} />
          {editing !== "new" && <button type="button" onClick={() => setEditing("new")} className={smallBtn}>+ Add service</button>}
        </div>
      </div>
      {editing === "new" && <ServiceForm s={null} onSubmit={submit} onCancel={() => setEditing(null)} />}
      <div className="divide-y divide-line">
        {(services as ServiceRow[]).map((s) =>
          editing === s.id ? (
            <ServiceForm key={s.id} s={s} onSubmit={submit} onCancel={() => setEditing(null)} />
          ) : (
            <div key={s.id} className={`flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between ${s.is_active ? "" : "opacity-55"}`}>
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {s.name}
                  {!s.is_active && <span className="ml-2 font-mono text-[11px] uppercase text-muted-foreground">Disabled</span>}
                </p>
                {s.description && <p className="text-xs text-muted-foreground">{s.description}</p>}
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {s.price_label}
                  {s.requires_quote && " · quote required"}
                  {s.duration_minutes ? ` · ~${s.duration_minutes} min` : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={() => setEditing(s.id)} className={ghostBtn}>Edit</button>
                <button type="button" onClick={() => toggle(s)} className={ghostBtn}>{s.is_active ? "Disable" : "Re-enable"}</button>
              </div>
            </div>
          ),
        )}
      </div>
    </Card>
  );
}

function ServiceForm({ s, onSubmit, onCancel }: { s: ServiceRow | null; onSubmit: (e: React.FormEvent<HTMLFormElement>, s: ServiceRow | null) => void; onCancel: () => void }) {
  return (
    <form onSubmit={(e) => onSubmit(e, s)} className="my-3 grid gap-3 rounded-md bg-paper p-3 border border-line sm:grid-cols-2">
      <label className="block"><Label>Service name</Label><input name="name" defaultValue={s?.name ?? ""} className={`${inputCls} bg-card`} /></label>
      <label className="block"><Label>Price or range</Label><input name="price" defaultValue={s?.price_label ?? ""} placeholder="$89 or $150–$300" className={`${inputCls} bg-card`} /></label>
      <label className="block sm:col-span-2"><Label>Description</Label><input name="description" defaultValue={s?.description ?? ""} className={`${inputCls} bg-card`} /></label>
      <label className="block"><Label>Est. duration (minutes)</Label><input name="duration" inputMode="numeric" defaultValue={s?.duration_minutes ?? ""} className={`${inputCls} bg-card`} /></label>
      <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="quote" defaultChecked={s?.requires_quote ?? false} className="size-4 accent-brand" />Requires a quote</label>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <button type="button" onClick={onCancel} className={ghostBtn}>Cancel</button>
        <button type="submit" className={saveBtn}>{s ? "Save service" : "Add service"}</button>
      </div>
    </form>
  );
}

function Hours() {
  const b = useBusiness();
  const refresh = useRefreshBusiness();
  const [hours, setHours] = useState<Hour[]>(() => normalizeHours(b.business_hours));
  const [status, setStatus] = useStatus();
  const set = (i: number, p: Partial<Hour>) => { setHours(hours.map((h, j) => (j === i ? { ...h, ...p } : h))); setStatus("Unsaved changes"); };
  async function save() {
    const bad = hours.find((h) => !h.closed && h.open >= h.close);
    if (bad) return setStatus(`${bad.day}: closing time must be after opening time.`);
    setStatus("Saving…");
    const err = await updateBusiness(b.id, { business_hours: hours as unknown as Json });
    if (err) return setStatus(err);
    await refresh();
    setStatus("Saved");
  }
  return (
    <Card>
      <SectionLabel>Business hours</SectionLabel>
      <div className="divide-y divide-line">
        {hours.map((h, i) => (
          <div key={h.day} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
            <label className="flex w-36 items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={!h.closed} onChange={(e) => set(i, { closed: !e.target.checked })} className="size-4 accent-brand" aria-label={`${h.day} open`} />
              {h.day}
            </label>
            {h.closed ? (
              <span className="font-mono text-[11px] text-muted-foreground">Closed</span>
            ) : (
              <div className="flex items-center gap-1.5 font-mono text-[11px]">
                <input type="time" value={h.open} onChange={(e) => set(i, { open: e.target.value })} aria-label={`${h.day} opening time`} className="rounded-lg bg-paper px-2 py-1 border border-line" />
                –
                <input type="time" value={h.close} onChange={(e) => set(i, { close: e.target.value })} aria-label={`${h.day} closing time`} className="rounded-lg bg-paper px-2 py-1 border border-line" />
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-end gap-3">
        <Status s={status} />
        <button type="button" onClick={save} className={saveBtn}>Save hours</button>
      </div>
    </Card>
  );
}

function EmergencyRules() {
  const b = useBusiness();
  const qc = useQueryClient();
  const { data: all } = useSuspenseQuery(rulesQuery(b.id));
  const rules = all.filter((r) => r.rule_type === "emergency");
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [kw, setKw] = useState("");
  const parseKw = (s: string) => Array.from(new Set(s.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean)));
  const [newText, setNewText] = useState("");
  const [status, setStatus] = useStatus();
  const refresh = () => qc.invalidateQueries({ queryKey: ["rules", b.id] });
  async function run(p: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
    setStatus("Saving…");
    const { data, error } = await p;
    if (error || !data?.length) { setStatus(error?.message ?? "Only the owner can change emergency rules."); return false; }
    await refresh();
    setStatus("Saved");
    return true;
  }
  async function add() {
    const d = newText.trim();
    if (!d) return setStatus("Describe the rule first.");
    if (rules.some((r) => r.description.toLowerCase() === d.toLowerCase())) return setStatus("That rule already exists.");
    const priority = Math.max(0, ...rules.map((r) => r.priority)) + 1;
    // New rules start with their description as the only trigger phrase; owners can add more via Edit.
    if (await run(supabase.from("business_rules").insert({ business_id: b.id, rule_type: "emergency", description: d, priority, keywords: [d.toLowerCase()] }).select("id"))) setNewText("");
  }
  return (
    <Card>
      <SectionLabel>Emergency situations</SectionLabel>
      <p className="mb-3 text-xs text-muted-foreground">
        The AI escalates immediately when a caller mentions any active rule. These saved rules are the only source of truth.
      </p>
      <ul className="space-y-2">
        {rules.map((r) => (
          <li key={r.id} className={`flex flex-wrap items-start gap-2.5 text-sm ${r.is_active ? "" : "opacity-55"}`}>
            <span className={`mt-1.5 size-2 shrink-0 rounded-full ${r.is_active ? "bg-tomato" : "bg-line"}`} />
            {editing === r.id ? (
              <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Rule description" className={`${inputCls} mt-0 min-w-0 flex-1`} />
                <input value={kw} onChange={(e) => setKw(e.target.value)} aria-label="Trigger words" placeholder="Trigger words, comma separated" className={`${inputCls} mt-0 w-full`} />
                <button type="button" className={saveBtn} onClick={async () => {
                  if (!text.trim()) return setStatus("Rule cannot be empty.");
                  if (await run(supabase.from("business_rules").update({ description: text.trim(), keywords: parseKw(kw) }).eq("id", r.id).select("id"))) setEditing(null);
                }}>Save</button>
                <button type="button" className={ghostBtn} onClick={() => setEditing(null)}>Cancel</button>
              </div>
            ) : (
              <>
                <span className="min-w-0 flex-1">{r.description}{!r.is_active && <span className="ml-2 font-mono text-[11px] uppercase text-muted-foreground">Disabled</span>}
                  <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground">Triggers: {r.keywords.length ? r.keywords.join(", ") : "none — this rule cannot match"}</span>
                </span>
                <div className="flex shrink-0 gap-1.5">
                  <button type="button" className={ghostBtn} onClick={() => { setEditing(r.id); setText(r.description); setKw(r.keywords.join(", ")); }}>Edit</button>
                  <button type="button" className={ghostBtn} onClick={() => run(supabase.from("business_rules").update({ is_active: !r.is_active }).eq("id", r.id).select("id"))}>
                    {r.is_active ? "Disable" : "Re-enable"}
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input value={newText} onChange={(e) => setNewText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder="e.g. Electrical sparks from equipment" aria-label="New emergency rule" className={`${inputCls} mt-0 min-w-0 flex-1`} />
        <button type="button" onClick={add} className={smallBtn}>+ Add rule</button>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="flex flex-wrap gap-3"><Link to="/rules-tests" className="inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline-offset-2 hover:underline">Run rules engine tests →</Link><Link to="/simulator" className="inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline-offset-2 hover:underline">AI receptionist simulator →</Link></span>
        <Status s={status} />
      </div>
    </Card>
  );
}
