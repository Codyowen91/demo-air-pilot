import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card, SectionLabel, PageHeader } from "@/components/ops";
import { useBusiness } from "@/hooks/use-business";
import { checkServiceArea, evaluateEscalation, getPrice, runRulesTestSuite } from "@/lib/rules-engine.functions";
import type { Suite } from "@/lib/rules-engine/tests";
import { runEscalationReviewTests } from "@/lib/escalations.functions";
import { runHardeningSuite } from "@/lib/simulator.functions";

export const Route = createFileRoute("/_authenticated/rules-tests")({
  head: () => ({
    meta: [
      { title: "Rules Engine Tests — AI Business Command Center" },
      { name: "description", content: "Run the deterministic business rules engine test suite for Demo Air HVAC." },
      { property: "og:title", content: "Rules Engine Tests — AI Business Command Center" },
      { property: "og:description", content: "Run the deterministic business rules engine test suite for Demo Air HVAC." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RulesTestsPage,
});

const inputCls = "w-full rounded-md bg-paper px-3 py-2 text-sm border border-line outline-none focus:ring-2 focus:ring-brand";
const btn = "inline-flex min-h-10 items-center justify-center rounded-md bg-ink px-4 text-sm font-semibold text-paper hover:bg-ink/85 disabled:opacity-50";

function RulesTestsPage() {
  const b = useBusiness();
  const run = useServerFn(runRulesTestSuite);
  const runReview = useServerFn(runEscalationReviewTests);
  const runHard = useServerFn(runHardeningSuite);
  const zipFn = useServerFn(checkServiceArea);
  const priceFn = useServerFn(getPrice);
  const escFn = useServerFn(evaluateEscalation);
  const [suite, setSuite] = useState<Suite | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [zip, setZip] = useState("30305");
  const [svc, setSvc] = useState("AC tune-up");
  const [msg, setMsg] = useState("My AC stopped working and it's 95 degrees inside");
  const [out, setOut] = useState("");

  async function runAll(which: "rules" | "review" | "hard" = "rules") {
    setBusy(true); setErr(""); setSuite(null);
    try { setSuite(await (which === "review" ? runReview : which === "hard" ? runHard : run)({ data: { businessId: b.id } })); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  const ask = async (p: Promise<unknown>) => { try { setOut(JSON.stringify(await p, null, 2)); } catch (e) { setOut((e as Error).message); } };
  const failed = suite?.results.filter((r) => !r.passed) ?? [];

  return (
    <AppShell>
      <PageHeader eyebrow={<>Developer</>} title={<>Rules engine tests</>} description={<>Deterministic decisions from your saved settings. No AI is involved.</>} />

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4">
        <Card>
          <SectionLabel>Automated suite</SectionLabel>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => runAll("rules")} disabled={busy} className={btn}>{busy ? "Running…" : "Run all tests"}</button>
            <button type="button" onClick={() => runAll("review")} disabled={busy} className={btn}>Run staff review tests</button>
            <button type="button" onClick={() => runAll("hard")} disabled={busy} className={btn}>Run Conversation Core A–R tests</button>
          </div>
          {err && <p className="mt-3 text-sm text-tomato">{err}</p>}
          {suite && (
            <div className="mt-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="suite-summary">
                {[["Total", suite.total], ["Passed", suite.passed], ["Failed", suite.failed], ["Pass rate", `${suite.passPct}%`]].map(([k, v]) => (
                  <div key={k} className="rounded-md bg-paper p-3 border border-line">
                    <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">{k}</p>
                    <p className="font-display text-xl font-semibold">{v}</p>
                  </div>
                ))}
              </div>
              {failed.length > 0 && (
                <div className="mt-4">
                  <SectionLabel>Failed tests</SectionLabel>
                  {failed.map((r) => (
                    <div key={r.category + r.name} className="mb-2 rounded-md bg-paper p-3 text-xs border border-line">
                      <p className="font-bold text-tomato">{r.category} — {r.name}</p>
                      <p className="mt-1 break-all font-mono">Expected: {r.expected}</p>
                      <p className="break-all font-mono">Actual: {r.actual}</p>
                    </div>
                  ))}
                </div>
              )}
              <ul className="mt-4 divide-y divide-line text-xs">
                {suite.results.map((r) => (
                  <li key={r.category + r.name} className="flex gap-2 py-1.5">
                    <span className={`font-mono font-bold ${r.passed ? "text-emerald" : "text-tomato"}`}>{r.passed ? "PASS" : "FAIL"}</span>
                    <span className="min-w-0 flex-1 break-words"><span className="text-muted-foreground">{r.category} · </span>{r.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card>
          <SectionLabel>Try a decision</SectionLabel>
          <div className="grid gap-2">
            <div className="flex min-w-0 gap-2"><input aria-label="ZIP code" value={zip} onChange={(e) => setZip(e.target.value)} className={inputCls} />
              <button type="button" className={btn} onClick={() => ask(zipFn({ data: { businessId: b.id, zip } }))}>Check ZIP</button></div>
            <div className="flex min-w-0 gap-2"><input aria-label="Service name" value={svc} onChange={(e) => setSvc(e.target.value)} className={inputCls} />
              <button type="button" className={btn} onClick={() => ask(priceFn({ data: { businessId: b.id, serviceName: svc } }))}>Get price</button></div>
            <div className="flex min-w-0 gap-2"><input aria-label="Customer message" value={msg} onChange={(e) => setMsg(e.target.value)} className={inputCls} />
              <button type="button" className={btn} onClick={() => ask(escFn({ data: { businessId: b.id, message: msg } }))}>Escalate?</button></div>
          </div>
          {out && <pre data-testid="decision-output" className="mt-3 overflow-x-auto rounded-md bg-paper p-3 font-mono text-[11px] border border-line">{out}</pre>}
        </Card>
      </div>
    </AppShell>
  );
}
