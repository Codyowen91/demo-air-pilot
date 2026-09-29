import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { StatusBadge, UrgencyBadge } from "@/components/ops";
import { escalations } from "@/lib/demo-data";

export const Route = createFileRoute("/_authenticated/escalations")({
  head: () => ({
    meta: [
      { title: "Escalations — AI Business Command Center" },
      { name: "description", content: "Situations the Demo Air HVAC AI receptionist flagged for human attention." },
      { property: "og:title", content: "Escalations — AI Business Command Center" },
      { property: "og:description", content: "Situations the Demo Air HVAC AI receptionist flagged for human attention." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EscalationsPage,
});

function EscalationsPage() {
  const open = escalations.filter((e) => e.status !== "Resolved");
  const resolved = escalations.filter((e) => e.status === "Resolved");

  return (
    <AppShell>
      <div className="animate-rise">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-brand">Needs a human</p>
        <h1 className="mt-1 font-display text-[30px] font-black leading-[0.95] tracking-tight md:text-4xl">Escalations</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {open.length} need attention · demo data
        </p>
      </div>

      <div className="mt-5 space-y-3">
        {open.map((e) => (
          <div key={e.id} className="rounded-2xl bg-card p-4 ring-1 ring-line">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-sm font-bold">{e.customer}</p>
                  <UrgencyBadge urgency={e.urgency} />
                  <StatusBadge status={e.status} />
                </div>
                <p className="mt-1 font-display text-sm font-bold text-tomato">{e.reason}</p>
              </div>
              <span className="font-mono text-[10px] text-muted-foreground">{e.raisedAt}</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{e.detail}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] text-muted-foreground">{e.phone}</span>
              <span className="text-line">·</span>
              <button className="rounded-full bg-brand px-3.5 py-1.5 font-display text-xs font-bold text-white transition-colors duration-200 hover:bg-brand-deep">
                Take over
              </button>
              <button className="rounded-full bg-card px-3.5 py-1.5 font-display text-xs font-bold text-muted-foreground ring-1 ring-line transition-colors duration-200 hover:text-ink">
                Mark resolved
              </button>
            </div>
          </div>
        ))}
      </div>

      {resolved.length > 0 && (
        <div className="mt-6">
          <p className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Resolved</p>
          <div className="space-y-2">
            {resolved.map((e) => (
              <div key={e.id} className="flex items-center gap-3 rounded-2xl bg-card p-4 opacity-70 ring-1 ring-line">
                <div className="min-w-0 flex-1">
                  <p className="font-display text-sm font-bold">{e.customer} — {e.reason}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{e.raisedAt}</p>
                </div>
                <StatusBadge status={e.status} />
              </div>
            ))}
          </div>
        </div>
      )}
    </AppShell>
  );
}
