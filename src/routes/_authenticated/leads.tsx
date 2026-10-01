import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge, UrgencyBadge } from "@/components/ops";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { LeadStatus } from "@/lib/demo-data";
import { useBusiness } from "@/hooks/use-business";
import { asUrgency, leadsQuery, timeAgo } from "@/lib/business-data";

export const Route = createFileRoute("/_authenticated/leads")({
  head: () => ({
    meta: [
      { title: "Leads — AI Business Command Center" },
      { name: "description", content: "All incoming leads captured by the Demo Air HVAC AI receptionist." },
      { property: "og:title", content: "Leads — AI Business Command Center" },
      { property: "og:description", content: "All incoming leads captured by the Demo Air HVAC AI receptionist." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LeadsPage,
});

const filters: Array<"All" | LeadStatus> = ["All", "New", "Review", "Qualified", "Booked", "Escalated", "Closed"];

function LeadsPage() {
  const business = useBusiness();
  const { data } = useSuspenseQuery(leadsQuery(business.id));
  const leads = data.map((l) => ({
    id: l.ref_code, name: l.customer_name, phone: l.phone ?? "—", service: l.service_requested,
    zip: l.zip ?? "—", urgency: asUrgency(l.urgency), status: l.status as LeadStatus,
    value: Number(l.estimated_value), receivedAt: timeAgo(l.received_at),
  }));
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const rows = filter === "All" ? leads : leads.filter((l) => l.status === filter);

  return (
    <AppShell>
      <div className="animate-rise">
        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-brand">Pipeline</p>
        <h1 className="mt-1 font-display text-2xl font-semibold leading-tight tracking-tight md:text-[28px]">Leads</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {leads.length} leads captured by the AI receptionist
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full px-3.5 py-1.5 font-display text-xs font-bold transition-colors duration-200 ${
              filter === f ? "bg-ink text-paper" : "bg-card text-muted-foreground border border-line hover:text-ink"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Desktop table */}
      <div className="mt-4 hidden overflow-hidden rounded-lg bg-card border border-line md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-paper/60 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">Phone</th>
              <th className="px-4 py-3 font-medium">Service</th>
              <th className="px-4 py-3 font-medium">ZIP</th>
              <th className="px-4 py-3 font-medium">Urgency</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Est. value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((lead) => (
              <tr key={lead.id} className="border-b border-line last:border-0 transition-colors duration-200 hover:bg-paper">
                <td className="px-4 py-3">
                  <p className="font-display font-bold">{lead.name}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{lead.id} · {lead.receivedAt}</p>
                </td>
                <td className="px-4 py-3 font-mono text-xs">{lead.phone}</td>
                <td className="px-4 py-3">{lead.service}</td>
                <td className="px-4 py-3 font-mono text-xs">{lead.zip}</td>
                <td className="px-4 py-3"><UrgencyBadge urgency={lead.urgency} /></td>
                <td className="px-4 py-3"><StatusBadge status={lead.status} /></td>
                <td className="px-4 py-3 text-right font-mono text-xs font-medium">${lead.value.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="mt-4 space-y-2 md:hidden">
        {rows.map((lead) => (
          <div key={lead.id} className="rounded-lg bg-card p-4 border border-line">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold">{lead.name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {lead.phone} · {lead.zip}
                </p>
              </div>
              <UrgencyBadge urgency={lead.urgency} />
            </div>
            <div className="mt-3 flex items-center justify-between">
              <p className="text-sm">{lead.service}</p>
              <p className="font-mono text-[11px] font-medium">${lead.value.toLocaleString()}</p>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <StatusBadge status={lead.status} />
              <span className="font-mono text-[11px] text-muted-foreground">{lead.receivedAt}</span>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
