import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Card, SectionLabel, StatusBadge, UrgencyBadge } from "@/components/ops";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { LeadStatus } from "@/lib/demo-data";
import { useBusiness } from "@/hooks/use-business";
import { appointmentsQuery, asUrgency, escalationsQuery, leadsQuery, notificationsQuery, timeAgo } from "@/lib/business-data";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Dashboard — AI Business Command Center" },
      { name: "description", content: "Demo Air HVAC command center: new leads, qualified leads, booked appointments, escalations, and recovered revenue at a glance." },
      { property: "og:title", content: "Dashboard — AI Business Command Center" },
      { property: "og:description", content: "AI receptionist command center for Demo Air HVAC." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

const toneDot = {
  emerald: "bg-emerald",
  tomato: "bg-tomato",
  cobalt: "bg-cobalt",
} as const;

function Dashboard() {
  const business = useBusiness();
  const { data: leadRows } = useSuspenseQuery(leadsQuery(business.id));
  const { data: appts } = useSuspenseQuery(appointmentsQuery(business.id));
  const { data: escs } = useSuspenseQuery(escalationsQuery(business.id));
  const { data: notes } = useSuspenseQuery(notificationsQuery(business.id));
  const leads = leadRows.map((l) => ({
    id: l.id, name: l.customer_name, service: l.service_requested, zip: l.zip ?? "—",
    urgency: asUrgency(l.urgency), status: l.status as LeadStatus, value: Number(l.estimated_value),
  }));
  const bookedAppts = appts.filter((a) => a.status !== "Cancelled");
  const openEsc = escs.filter((e) => e.status !== "Resolved");
  const dashboardStats = {
    newLeads: leads.length,
    qualifiedLeads: leads.filter((l) => ["Qualified", "Booked"].includes(l.status)).length,
    bookedAppointments: bookedAppts.length,
    escalations: openEsc.length,
    recoveredRevenue: bookedAppts.reduce((s, a) => s + Number(a.value), 0),
  };
  const recentActivity = notes.map((n) => ({
    id: n.id, text: n.title, time: timeAgo(n.created_at),
    tone: (["emerald", "tomato", "cobalt"].includes(n.tone) ? n.tone : "cobalt") as keyof typeof toneDot,
  }));
  const today = new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: business.timezone });
  return (
    <AppShell>
      <div className="flex items-end justify-between gap-3 animate-rise">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-brand">
            Today · {today}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold leading-tight tracking-tight md:text-[28px]">
            Command
            <br className="md:hidden" /> Center
          </h1>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Recovered
          </p>
          <p className="font-display text-2xl font-semibold leading-none text-emerald md:text-3xl">
            ${dashboardStats.recoveredRevenue.toLocaleString()}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">Booked value</p>
        </div>
      </div>

      <div className="mt-5">
        <SectionLabel>This week</SectionLabel>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="animate-rise rounded-lg bg-emerald p-4 text-primary-foreground ring-1 ring-black/5 [animation-delay:100ms]">
            <p className="font-mono text-[11px] uppercase tracking-wider opacity-80">New Leads</p>
            <p className="mt-1.5 font-display text-4xl font-semibold leading-none">{dashboardStats.newLeads}</p>
            <p className="mt-2 font-mono text-[11px] opacity-85">All captured leads</p>
          </div>
          <Card className="animate-rise [animation-delay:160ms]">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Qualified</p>
            <p className="mt-1.5 font-display text-4xl font-semibold leading-none">{dashboardStats.qualifiedLeads}</p>
            <p className="mt-2 font-mono text-[11px] text-muted-foreground">{dashboardStats.newLeads ? Math.round((dashboardStats.qualifiedLeads / dashboardStats.newLeads) * 100) : 0}% pass rate</p>
          </Card>
          <Card className="animate-rise [animation-delay:220ms]">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Booked Appts</p>
            <p className="mt-1.5 font-display text-4xl font-semibold leading-none">{dashboardStats.bookedAppointments}</p>
            <p className="mt-2 font-mono text-[11px] text-muted-foreground">{appts.filter((a) => a.status === "Pending").length} pending</p>
          </Card>
          <Card className="animate-rise [animation-delay:280ms]">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Escalations</p>
            <p className="mt-1.5 font-display text-4xl font-semibold leading-none text-tomato">{dashboardStats.escalations}</p>
            <p className="mt-2 font-mono text-[11px] text-muted-foreground">{openEsc.filter((e) => e.urgency === "Urgent").length} urgent</p>
          </Card>
        </div>
      </div>

      <section className="mt-6">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold tracking-tight">Recent leads</h2>
          <Link
            to="/leads"
            className="rounded-md bg-brand px-4 py-2 font-display text-sm font-bold text-primary-foreground transition-colors duration-200 hover:bg-brand-deep"
          >
            View all
          </Link>
        </div>
        <div className="overflow-hidden rounded-lg bg-card border border-line">
          <div className="flex items-center justify-between border-b border-line bg-paper/60 px-4 py-3">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Lead</span>
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Status / Value</span>
          </div>
          {leads.slice(0, 4).map((lead, i) => (
            <div
              key={lead.id}
              className={`flex items-center gap-3 px-4 py-3 transition-colors duration-200 hover:bg-paper ${i < 3 ? "border-b border-line" : ""}`}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-bold">{lead.name}</p>
                <p className="truncate font-mono text-[11px] text-muted-foreground">
                  {lead.service} · {lead.zip}
                </p>
              </div>
              <UrgencyBadge urgency={lead.urgency} />
              <div className="shrink-0 text-right">
                <StatusBadge status={lead.status} />
                <p className="mt-1 font-mono text-[11px] font-medium">${lead.value.toLocaleString()}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold tracking-tight">Recent activity</h2>
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Live</span>
        </div>
        <div className="space-y-2">
          {recentActivity.map((item) => (
            <div key={item.id} className="flex items-center gap-3 rounded-md bg-card p-3 border border-line">
              <span className={`size-2 shrink-0 rounded-full ${toneDot[item.tone]}`} />
              <p className="flex-1 text-pretty text-sm">{item.text}</p>
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{item.time}</span>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
