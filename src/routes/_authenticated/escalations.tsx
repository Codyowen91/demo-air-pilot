import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { EmergencyBadge, SimBadge, StatusBadge, UrgencyBadge, PageHeader } from "@/components/ops";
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
  const rank = (e: (typeof data)[number]) => (e.is_emergency ? 0 : e.urgency === "Urgent" ? 1 : e.urgency === "High" ? 2 : 3);
  const open = items.filter((e) => e.status !== "Resolved").sort((a, b) => rank(a) - rank(b) || b.raised_at.localeCompare(a.raised_at));
  const groupOf = (e: (typeof data)[number]) => (rank(e) === 0 ? "Emergency" : rank(e) <= 2 ? "High priority" : "Normal");
  const resolved = items.filter((e) => e.status === "Resolved");
  const counts = {
    escalation: data.filter((e) => e.kind === "escalation" && e.status !== "Resolved").length,
    staff_follow_up: data.filter((e) => e.kind === "staff_follow_up" && e.status !== "Resolved").length,
  };

  return (
    <AppShell>
      <PageHeader eyebrow={<>Needs a human</>} title={<>Escalations</>} description={<>{counts.escalation + counts.staff_follow_up} need attention</>} />

      <div className="mt-5 grid grid-cols-2 gap-2" role="tablist">
        {([["escalation", "Escalations"], ["staff_follow_up", "Staff follow-ups"]] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`min-h-11 rounded-md px-3 text-sm font-semibold border transition-colors ${tab === k ? "bg-ink text-paper border-ink" : "bg-card text-muted-foreground border-line hover:text-ink"}`}>
            {label} ({counts[k]})
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-2">
        {open.length === 0 && <p className="text-sm text-muted-foreground">Nothing open right now.</p>}
        {open.map((e, i) => {
          const g = groupOf(e);
          const showHead = i === 0 || groupOf(open[i - 1]!) !== g;
          return (
            <div key={e.id}>
              {showHead && <p className={`mb-2 mt-5 text-xs font-semibold uppercase tracking-wider first:mt-0 ${g === "Emergency" ? "text-tomato" : "text-muted-foreground"}`}>{g}</p>}
              <Link to="/escalations/$id" params={{ id: e.id }}
                className={`grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border bg-card p-4 shadow-card transition-colors sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${e.is_emergency ? "border-tomato/50 border-l-4 border-l-tomato" : "border-line hover:border-ink/20"}`}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {e.is_emergency && <EmergencyBadge />}
                    <UrgencyBadge urgency={asUrgency(e.urgency)} />
                    <StatusBadge status={e.status} />
                    {e.is_simulation && <SimBadge />}
                  </div>
                  <p className={`mt-2 break-words font-display text-[15px] font-semibold ${e.is_emergency ? "text-tomato" : ""}`}>{e.reason}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{e.customer_name} · {fmtDate(e.raised_at, tz)}, {fmtTime(e.raised_at, tz)}</p>
                </div>
                <span className={`inline-flex min-h-10 items-center justify-center rounded-md px-4 text-sm font-semibold ${e.status === "New" ? "bg-ink text-paper" : "border border-line"}`}>
                  {e.status === "New" ? "Review" : "Continue"} →
                </span>
              </Link>
            </div>
          );
        })}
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
