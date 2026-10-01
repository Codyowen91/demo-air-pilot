import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { btnPrimary, btnSecondary, Card, PageHeader, StatusBadge, UrgencyBadge } from "@/components/ops";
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
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: business.timezone });
  const emergencies = openEsc.filter((e) => e.is_emergency);
  const urgentOpen = openEsc.filter((e) => e.is_emergency || e.urgency === "Urgent");
  const passRate = dashboardStats.newLeads ? Math.round((dashboardStats.qualifiedLeads / dashboardStats.newLeads) * 100) : 0;
  const pending = appts.filter((a) => a.status === "Pending").length;
  const kpis = [
    { label: "New leads", value: dashboardStats.newLeads, sub: "All captured leads", to: "/leads" as const },
    { label: "Qualified", value: dashboardStats.qualifiedLeads, sub: `${passRate}% of leads`, to: "/leads" as const },
    { label: "Booked appointments", value: dashboardStats.bookedAppointments, sub: `${pending} pending confirmation`, to: "/appointments" as const },
  ];
  return (
    <AppShell>
      <PageHeader
        eyebrow={today}
        title="Dashboard"
        description="Your AI receptionist's leads, bookings and anything that needs a person."
        actions={<><Link to="/simulator" className={btnSecondary}>Open simulator</Link><Link to="/escalations" className={btnPrimary}>Review queue</Link></>}
      />

      {urgentOpen.length > 0 ? (
        <Link to="/escalations" className="mb-6 flex items-center gap-3 rounded-lg border border-tomato/30 bg-tomato-soft p-4 transition-colors hover:border-tomato/60">
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-md bg-tomato text-primary-foreground"><AlertTriangle className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-tomato">{urgentOpen.length} urgent {urgentOpen.length === 1 ? "item needs" : "items need"} a person now</p>
            <p className="truncate text-sm text-ink/75">{emergencies.length ? `${emergencies.length} emergency · ` : ""}{urgentOpen[0]!.customer_name} — {urgentOpen[0]!.reason}</p>
          </div>
          <span className="hidden shrink-0 text-sm font-semibold text-tomato sm:inline">Review →</span>
        </Link>
      ) : (
        <div className="mb-6 flex items-center gap-3 rounded-lg border border-line bg-card p-4 text-sm">
          <CheckCircle2 aria-hidden className="size-5 shrink-0 text-emerald" /> <span>No urgent items. The AI receptionist is handling things.</span>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,2fr)]">
        <Card className="flex flex-col justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">Recovered booked value</p>
            <p className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">${dashboardStats.recoveredRevenue.toLocaleString()}</p>
            <p className="mt-2 text-sm text-muted-foreground">From {dashboardStats.bookedAppointments} active appointments</p>
          </div>
          <Link to="/escalations" className="mt-6 flex items-center justify-between rounded-md border border-line bg-paper px-4 py-3 transition-colors hover:border-ink/20">
            <span className="text-sm font-medium">Open escalations</span>
            <span className="flex items-center gap-2">
              <span className={`font-display text-2xl font-semibold ${dashboardStats.escalations ? "text-tomato" : ""}`}>{dashboardStats.escalations}</span>
              {urgentOpen.length > 0 && <span className="text-xs font-semibold text-tomato">{urgentOpen.length} urgent</span>}
            </span>
          </Link>
        </Card>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {kpis.map((k, i) => (
            <Link key={k.label} to={k.to} className={`flex flex-col rounded-lg border border-line bg-card p-5 shadow-card transition-colors hover:border-ink/20 ${i === 2 ? "col-span-2 sm:col-span-1" : ""}`}>
              <p className="text-sm font-medium text-muted-foreground">{k.label}</p>
              <p className="mt-2 font-display text-3xl font-semibold tracking-tight">{k.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{k.sub}</p>
              <p className="mt-auto hidden pt-4 text-sm font-semibold text-brand lg:block">View →</p>
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-lg border border-line bg-card shadow-card">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="font-display text-base font-semibold">Recent leads</h2>
            <Link to="/leads" className="-my-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">View all</Link>
          </div>
          <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_auto_auto_auto] gap-4 bg-paper px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground md:grid">
            <span>Customer</span><span>Issue</span><span>Priority</span><span>Status</span><span className="text-right">Value</span>
          </div>
          <ul className="divide-y divide-line">
            {leads.slice(0, 5).map((l) => (
              <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 px-5 py-3.5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_auto_auto_auto] md:items-center md:gap-4">
                <p className="truncate text-sm font-semibold">{l.name}</p>
                <p className="text-right text-sm font-semibold md:order-last">${l.value.toLocaleString()}</p>
                <p className="truncate text-sm text-muted-foreground">{l.service} · {l.zip}</p>
                <div className="flex justify-end gap-1.5 md:contents"><UrgencyBadge urgency={l.urgency} /><StatusBadge status={l.status} /></div>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-lg border border-line bg-card shadow-card">
          <div className="border-b border-line px-5 py-4"><h2 className="font-display text-base font-semibold">Recent activity</h2></div>
          <ul className="divide-y divide-line">
            {recentActivity.map((a) => (
              <li key={a.id} className="flex gap-3 px-5 py-3">
                <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${toneDot[a.tone]}`} />
                <div className="min-w-0"><p className="text-sm">{a.text}</p><p className="text-xs text-muted-foreground">{a.time}</p></div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
