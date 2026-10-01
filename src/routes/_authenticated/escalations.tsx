import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge, UrgencyBadge } from "@/components/ops";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useBusiness } from "@/hooks/use-business";
import { asUrgency, escalationsQuery, fmtDate, fmtTime } from "@/lib/business-data";

export const Route = createFileRoute("/_authenticated/escalations")({
  head: () => ({
    meta: [
      { title: "Escalations — AI Business Command Center" },
      { name: "description", content: "Situations the Demo Air HVAC AI receptionist flagged for human attention, and staff follow-ups." },
      { property: "og:title", content: "Escalations — AI Business Command Center" },
      { property: "og:description", content: "Situations the Demo Air HVAC AI receptionist flagged for human attention, and staff follow-ups." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EscalationsPage,
});

function EscalationsPage() {
  const business = useBusiness();
  const tz = business.timezone;
  const { data } = useSuspenseQuery(escalationsQuery(business.id));
  const [tab, setTab] = useState<"escalation" | "staff_follow_up">("escalation");
  const items = data.filter((e) => e.kind === tab);
  const open = items.filter((e) => e.status !== "Resolved");
  const resolved = items.filter((e) => e.status === "Resolved");
  const counts = {
    escalation: data.filter((e) => e.kind === "escalation" && e.status !== "Resolved").length,
    staff_follow_up: data.filter((e) => e.kind === "staff_follow_up" && e.status !== "Resolved").length,
  };

  return (
    <AppShell>
      <div className="animate-rise">
        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-brand">Needs a human</p>
        <h1 className="mt-1 font-display text-2xl font-semibold leading-tight tracking-tight md:text-[28px]">Escalations</h1>
        <p className="mt-2 text-sm text-muted-foreground">{counts.escalation + counts.staff_follow_up} need attention</p>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2" role="tablist">
        {([["escalation", "Escalations"], ["staff_follow_up", "Staff follow-ups"]] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`min-h-11 rounded-full px-3 font-display text-sm font-bold ring-1 transition-colors ${tab === k ? "bg-ink text-paper ring-ink" : "bg-card text-muted-foreground ring-line"}`}>
            {label} ({counts[k]})
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {open.length === 0 && <p className="text-sm text-muted-foreground">Nothing open right now.</p>}
        {open.map((e) => (
          <Link key={e.id} to="/escalations/$id" params={{ id: e.id }}
            className={`block rounded-lg p-4 ring-1 transition-colors hover:bg-paper ${e.is_emergency ? "bg-tomato/5 ring-2 ring-tomato" : "bg-card ring-line"}`}>
            {e.is_emergency && (
              <p className="mb-2 inline-block rounded-full bg-tomato px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wide text-primary-foreground">Emergency</p>
            )}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-sm font-bold">{e.customer_name}</p>
                  <UrgencyBadge urgency={asUrgency(e.urgency)} />
                  <StatusBadge status={e.status} />
                  {e.is_simulation && <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">AI simulator</span>}
                </div>
                <p className={`mt-1 break-words font-display text-sm font-bold ${e.is_emergency ? "text-tomato" : ""}`}>{e.reason}</p>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">{fmtDate(e.raised_at, tz)} · {fmtTime(e.raised_at, tz)}</span>
            </div>
            <p className="mt-2 font-display text-xs font-bold text-brand">Review →</p>
          </Link>
        ))}
      </div>

      {resolved.length > 0 && (
        <div className="mt-6">
          <p className="mb-2.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Resolved (history)</p>
          <div className="space-y-2">
            {resolved.map((e) => (
              <Link key={e.id} to="/escalations/$id" params={{ id: e.id }} className="flex items-center gap-3 rounded-lg bg-card p-4 border border-line hover:bg-paper">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-display text-sm font-bold">{e.is_emergency ? "Emergency · " : ""}{e.customer_name} — {e.reason}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{fmtDate(e.raised_at, tz)} · {fmtTime(e.raised_at, tz)}</p>
                </div>
                <StatusBadge status={e.status} />
              </Link>
            ))}
          </div>
        </div>
      )}
    </AppShell>
  );
}
