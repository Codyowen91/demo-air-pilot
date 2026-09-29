import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { SectionLabel, StatusBadge } from "@/components/ops";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useBusiness } from "@/hooks/use-business";
import { appointmentsQuery, fmtDate, fmtTime } from "@/lib/business-data";

export const Route = createFileRoute("/_authenticated/appointments")({
  head: () => ({
    meta: [
      { title: "Appointments — AI Business Command Center" },
      { name: "description", content: "Scheduled appointments booked by the Demo Air HVAC AI receptionist." },
      { property: "og:title", content: "Appointments — AI Business Command Center" },
      { property: "og:description", content: "Scheduled appointments booked by the Demo Air HVAC AI receptionist." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AppointmentsPage,
});

function AppointmentsPage() {
  const business = useBusiness();
  const tz = business.timezone;
  const { data } = useSuspenseQuery(appointmentsQuery(business.id));
  const appointments = data.map((a) => ({
    id: a.id, customer: a.customer_name, service: a.service_label, date: fmtDate(a.starts_at, tz),
    window: `${fmtTime(a.starts_at, tz)} – ${fmtTime(a.ends_at, tz)}`, address: a.address ?? "",
    status: a.status, value: Number(a.value), source: a.source,
  }));
  const upcoming = appointments.filter((a) => a.status !== "Completed");
  const completed = appointments.filter((a) => a.status === "Completed");

  return (
    <AppShell>
      <div className="animate-rise">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-brand">Schedule</p>
        <h1 className="mt-1 font-display text-[30px] font-black leading-[0.95] tracking-tight md:text-4xl">Appointments</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {upcoming.length} upcoming · {completed.length} completed
        </p>
      </div>

      <div className="mt-5">
        <SectionLabel>Upcoming</SectionLabel>
        <div className="space-y-2">
          {upcoming.map((a) => (
            <div key={a.id} className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-line transition-colors duration-200 hover:bg-paper sm:flex-row sm:items-center">
              <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-paper text-center ring-1 ring-line">
                <div>
                  <p className="font-display text-sm font-black leading-none">{a.date.split(", ")[1]}</p>
                  <p className="font-mono text-[9px] uppercase tracking-wide text-muted-foreground">{a.date.split(",")[0]}</p>
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-sm font-bold">{a.customer}</p>
                  <StatusBadge status={a.status} />
                </div>
                <p className="mt-0.5 text-sm">{a.service}</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {a.window} · {a.address}
                </p>
              </div>
              <div className="shrink-0 text-left sm:text-right">
                <p className="font-mono text-sm font-medium">${a.value.toLocaleString()}</p>
                <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">{a.source}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6">
        <SectionLabel>Completed</SectionLabel>
        <div className="space-y-2">
          {completed.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-2xl bg-card p-4 opacity-70 ring-1 ring-line">
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-bold">{a.customer} — {a.service}</p>
                <p className="font-mono text-[11px] text-muted-foreground">{a.date} · {a.address}</p>
              </div>
              <StatusBadge status={a.status} />
              <p className="font-mono text-sm font-medium">${a.value.toLocaleString()}</p>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
