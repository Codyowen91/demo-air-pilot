import { Bot } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card, SectionLabel, PageHeader } from "@/components/ops";
import { useBusiness } from "@/hooks/use-business";
import { supabase } from "@/integrations/supabase/client";
import { runSimScenario, sendSimMessage } from "@/lib/simulator.functions";
import { SIM_SCENARIOS, type SimScenarioResult } from "@/lib/simulator/scenario-names";

export const Route = createFileRoute("/_authenticated/simulator")({
  head: () => ({
    meta: [
      { title: "AI Receptionist Simulator — AI Business Command Center" },
      { name: "description", content: "Internal text-only simulation of the Demo Air HVAC AI receptionist, governed by the rules engine." },
      { property: "og:title", content: "AI Receptionist Simulator — AI Business Command Center" },
      { property: "og:description", content: "Internal text-only simulation of the Demo Air HVAC AI receptionist, governed by the rules engine." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SimulatorPage,
});

type Turn = Awaited<ReturnType<typeof sendSimMessage>>;
type Msg = { from: "customer" | "ai"; text: string };
const KEY = "sim-conversation-id";
const btn = "inline-flex min-h-10 items-center justify-center rounded-md bg-ink px-4 text-sm font-semibold text-paper hover:bg-ink/85 disabled:opacity-50";
const ghost = "inline-flex min-h-10 items-center justify-center rounded-md border border-line bg-card px-3 text-sm font-semibold hover:bg-paper disabled:opacity-50";

function Row({ k, v, tone }: { k: string; v: React.ReactNode; tone?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line/60 py-2 text-[13px] last:border-0">
      <span className="shrink-0 text-muted-foreground">{k}</span>
      <span className={`min-w-0 break-words text-right font-medium ${tone ?? ""}`}>{v ?? "—"}</span>
    </div>
  );
}

function SimulatorPage() {
  const b = useBusiness();
  const send = useServerFn(sendSimMessage);
  const runScenario = useServerFn(runSimScenario);
  const [convId, setConvId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [last, setLast] = useState<Turn | null>(null);
  const [state, setState] = useState<Turn["state"] | null>(null);
  const [decisions, setDecisions] = useState<Turn["decisions"] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [dev, setDev] = useState(false);
  const [results, setResults] = useState<SimScenarioResult[]>([]);
  const [running, setRunning] = useState<number | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.localStorage.getItem(KEY);
    inputRef.current?.focus();
    if (!id) return;
    (async () => {
      const { data: c } = await supabase.from("conversations").select("id, sim_state, messages(sender, body, sent_at)").eq("id", id).eq("is_simulation", true).maybeSingle();
      if (!c) { window.localStorage.removeItem(KEY); return; }
      setConvId(c.id);
      setMsgs([...c.messages].sort((a, x) => a.sent_at.localeCompare(x.sent_at)).map((m) => ({ from: m.sender === "ai" ? "ai" : "customer", text: m.body })));
      const s = c.sim_state as unknown as Turn["state"] & { decisions?: Turn["decisions"] };
      if (s && "turns" in s) { setState(s); setDecisions(s.decisions ?? null); }
    })();
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [msgs, busy]);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const m = text.trim();
    if (!m || busy) return;
    setText(""); setErr(""); setBusy(true);
    setMsgs((x) => [...x, { from: "customer", text: m }]);
    try {
      const r = await send({ data: { businessId: b.id, conversationId: convId, message: m } });
      setConvId(r.conversationId); window.localStorage.setItem(KEY, r.conversationId);
      setMsgs((x) => [...x, { from: "ai", text: r.reply }]);
      setLast(r); setState(r.state); setDecisions(r.decisions);
    } catch (e2) {
      setErr(`Message could not be processed: ${(e2 as Error).message}. No business answer was given.`);
    }
    setBusy(false);
    inputRef.current?.focus();
  }

  function reset() {
    window.localStorage.removeItem(KEY);
    setConvId(null); setMsgs([]); setLast(null); setState(null); setDecisions(null); setErr("");
    inputRef.current?.focus();
  }

  async function runAll() {
    setResults([]);
    for (let i = 0; i < SIM_SCENARIOS.length; i++) {
      setRunning(i);
      try { const r = await runScenario({ data: { businessId: b.id, index: i } }); setResults((x) => [...x, r]); }
      catch (e) { setResults((x) => [...x, { index: i, name: SIM_SCENARIOS[i]!, passed: false, checks: [], turns: [], error: (e as Error).message, ms: 0 }]); }
    }
    setRunning(null);
  }
  const passed = results.filter((r) => r.passed).length;
  const d = decisions;

  return (
    <AppShell>
      <PageHeader eyebrow={<>Internal prototype</>} title={<>AI Receptionist Simulator</>} description={<>Act as a customer. Replies come from an automated AI receptionist that may only repeat what the rules engine decided. Text only — nothing is sent to real customers.</>} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-h-[460px] flex-col overflow-hidden rounded-lg border border-line bg-card shadow-card">
          <div className="border-b border-dashed border-line bg-surface px-4 py-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Simulation · not a real customer conversation
          </div>
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-md bg-brand-soft text-brand"><Bot className="size-5" /></span>
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-semibold">Automated AI receptionist</p>
                <p className="truncate text-xs text-muted-foreground">Not a human · decisions by the rules engine</p>
              </div>
            </div>
            <button type="button" onClick={reset} disabled={busy} className={ghost}>New conversation</button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ maxHeight: 520 }}>
            {msgs.length === 0 && <p className="text-sm text-muted-foreground">Try: “My AC stopped working” or “How much is a full system replacement?”</p>}
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.from === "customer" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${m.from === "customer" ? "rounded-br-sm bg-ink text-paper" : "rounded-bl-sm border border-line bg-paper"}`}>
                  <p>{m.text}</p>
                  <p className={`mt-1 font-mono text-[11px] ${m.from === "customer" ? "text-paper/50" : "text-muted-foreground"}`}>{m.from === "ai" ? "AI receptionist (automated)" : "You (simulated customer)"}</p>
                </div>
              </div>
            ))}
            {busy && <p className="font-mono text-[11px] text-muted-foreground">AI receptionist is checking the rules engine…</p>}
            <div ref={endRef} />
          </div>
          {err && <p className="mx-4 mb-2 rounded-md bg-tomato/10 px-3 py-2 text-xs text-tomato">{err}</p>}
          <form
            onSubmit={submit}
            className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 border-t border-line bg-card p-3 md:static"
          >
            <textarea
              ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={1000}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(); } }}
              placeholder="Type as the customer…" aria-label="Customer message"
              className="min-h-12 min-w-0 w-full resize-none rounded-md border border-line bg-paper px-3 py-2 text-base outline-none focus:ring-2 focus:ring-brand md:text-sm"
            />
            <button type="submit" disabled={busy || !text.trim()} className={`${btn} min-h-12 shrink-0`}>Send</button>
          </form>
        </div>

        <div className="space-y-4">
          <Card>
            <SectionLabel>Status</SectionLabel>
            <Row k="Escalation" v={state?.escalated ? `Escalated · ${state.escalation?.priority}` : "None"} tone={state?.escalated ? "text-tomato" : ""} />
            <Row k="Booking" v={state?.booked ? `Booked ${state.booked.label} · ${state.booked.refCode}` : d?.booking.attempted ? `Not booked (${d.booking.code})` : state?.offered.length ? `${state.offered.length} slot(s) offered` : "Not booked"} tone={state?.booked ? "text-emerald" : ""} />
            <Row k="AI service" v={last ? (last.aiStatus === "ok" ? (last.validation.usedFallback ? "OK · safe template used" : "OK") : `Failed — staff follow-up`) : "—"} tone={last && last.aiStatus !== "ok" ? "text-tomato" : ""} />
          </Card>
          <Card>
            <SectionLabel>Lead information</SectionLabel>
            <Row k="Name" v={state?.name} />
            <Row k="Phone" v={state?.phone} />
            <Row k="Address" v={state?.address && state.addressConfirmed ? `${state.address} (customer-provided, stored)` : state?.address ? "Unconfirmed — not used for booking" : state ? "Missing — needed before booking" : null} tone={state && !state.addressConfirmed ? "text-muted-foreground" : ""} />
            {state?.booked?.address && <Row k="Booked address" v={state.booked.address} tone="text-emerald" />}
            {d?.booking.code === "address_required" && <Row k="Booking" v="Blocked — service address needed" tone="text-tomato" />}
            {(state?.corrections?.length ?? 0) > 0 && <Row k="Corrected" v={state!.corrections.map((x) => x.field).join(", ")} />}
            <Row k="ZIP" v={state?.zip} />
            <Row k="Problem" v={state?.problem} />
            <Row k="Service" v={state?.service ?? state?.serviceUnlisted} />
            <Row k="Indoor temp" v={state?.indoorF != null ? `${state.indoorF}°F${state.indoorRaw?.endsWith("C") ? ` (${state.indoorRaw})` : ""}` : null} />
            <Row k="Outdoor temp" v={state?.outdoorF != null ? `${state.outdoorF}°F${state.outdoorRaw?.endsWith("C") ? ` (${state.outdoorRaw})` : ""}` : null} />
            <Row k="Urgency (engine)" v={state ? (state.escalated ? (state.escalation?.priority === "urgent" ? "Urgent" : "High") : "Normal") : null} />
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <SectionLabel>Rules decision</SectionLabel>
              <button type="button" onClick={() => setDev((v) => !v)} className={ghost}>{dev ? "Hide" : "Developer"} view</button>
            </div>
            <Row k="Service area" v={d ? (d.serviceArea.checked ? (d.serviceArea.allowed ? `In area (${d.serviceArea.zip})` : "Outside / invalid") : "Not checked") : null} />
            <Row k="Business hours" v={d ? (d.hours.open ? "Open now" : "Closed now") : null} />
            <Row k="Emergency" v={d ? (d.emergency.emergency ? d.emergency.rule : d.emergency.needsInfo.length ? `Needs ${d.emergency.needsInfo.join(", ")}` : "No") : null} />
            <Row k="Escalation" v={d ? (d.escalation.escalate ? `Yes · ${d.escalation.priority}` : "No") : null} />
            <Row k="Price" v={d?.price.text ?? (d ? "—" : null)} />
            <Row k="Availability" v={d ? (d.availability.checked ? `${d.availability.slots.length} slot(s)` : "Not checked") : null} />
            {dev && (
              <div className="mt-3 space-y-2">
                <p className="font-mono text-[11px] uppercase text-muted-foreground">AI extraction (last turn)</p>
                <pre className="max-h-56 overflow-auto rounded-md bg-paper p-2 text-[11px] border border-line">{JSON.stringify(last?.extraction ?? null, null, 2)}</pre>
                <p className="font-mono text-[11px] uppercase text-muted-foreground">Verified statements given to AI</p>
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-paper p-2 text-[11px] border border-line">{(last?.statements ?? []).join("\n")}</pre>
                <p className="font-mono text-[11px] uppercase text-muted-foreground">Reply validation</p>
                <pre className="overflow-auto whitespace-pre-wrap rounded-md bg-paper p-2 text-[11px] border border-line">{JSON.stringify(last ? { ...last.validation, aiStatus: last.aiStatus, aiError: last.aiError, model: last.model } : null, null, 2)}</pre>
                <p className="font-mono text-[11px] uppercase text-muted-foreground">Full rules decision</p>
                <pre className="max-h-72 overflow-auto rounded-md bg-paper p-2 text-[11px] border border-line">{JSON.stringify(d, null, 2)}</pre>
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="mt-4">
        <Card>
          <SectionLabel>Simulator test scenarios ({SIM_SCENARIOS.length})</SectionLabel>
          <p className="mb-3 text-xs text-muted-foreground">Each runs real AI + rules engine on temporary records, checks what the AI said and what the engine decided, then deletes the records.</p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={runAll} disabled={running !== null} className={btn}>{running !== null ? `Running ${running + 1}/${SIM_SCENARIOS.length}…` : "Run all scenarios"}</button>
            {results.length > 0 && <p className="font-mono text-xs">{passed}/{results.length} passed · {results.length - passed} failed</p>}
          </div>
          <div className="mt-3 space-y-2">
            {results.map((r) => (
              <details key={r.index} className={`rounded-md p-3 ring-1 ${r.passed ? "ring-line" : "bg-tomato/5 ring-tomato/40"}`}>
                <summary className="cursor-pointer text-sm font-bold">
                  <span className={r.passed ? "text-emerald" : "text-tomato"}>{r.passed ? "PASS" : "FAIL"}</span> {r.index + 1}. {r.name} <span className="font-mono text-[11px] text-muted-foreground">{(r.ms / 1000).toFixed(1)}s</span>
                </summary>
                {r.error && <p className="mt-2 text-xs text-tomato">Error: {r.error}</p>}
                {r.turns.map((t, i) => (
                  <div key={i} className="mt-2 text-xs">
                    <p><b>Customer:</b> {t.customer}</p>
                    <p><b>AI{t.usedFallback ? " (safe template)" : ""}:</b> {t.reply}</p>
                    {t.issues.length > 0 && <p className="text-muted-foreground">Validator: {t.issues.join("; ")}</p>}
                  </div>
                ))}
                <ul className="mt-2 space-y-1">
                  {r.checks.map((c, i) => (
                    <li key={i} className="text-xs"><span className={c.ok ? "text-emerald" : "text-tomato"}>{c.ok ? "✓" : "✗"}</span> {c.label}{!c.ok && <span className="block break-words font-mono text-[11px] text-muted-foreground">{c.detail}</span>}</li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
