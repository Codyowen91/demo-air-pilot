import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { SectionLabel, StatusBadge, PageHeader } from "@/components/ops";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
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
  const { data: slots } = useQuery({
    queryKey: ["open-slots", business.id],
    queryFn: async () => (await supabase.from("availability_slots").select("id, starts_at, ends_at, is_booked").eq("business_id", business.id).gte("starts_at", new Date().toISOString()).order("starts_at").limit(40)).data ?? [],
  });
  const openSlots = (slots ?? []).filter((s) => !s.is_booked);
  const bookedSlots = (slots ?? []).filter((s) => s.is_booked).length;
  const upcoming = appointments.filter((a) => a.status !== "Completed");
  const completed = appointments.filter((a) => a.status === "Completed");

  return (
    <AppShell>
      <PageHeader eyebrow={<>Schedule</>} title={<>Appointments</>} description={<>{upcoming.length} upcoming · {completed.length} completed</>} />

      <section className="mb-6 rounded-lg border border-line bg-card p-5 shadow-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold">Upcoming time slots</h2>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded border border-emerald/30 bg-emerald/10 px-2 py-1 text-emerald"><span aria-hidden className="size-2 rounded-full border-2 border-emerald" />{openSlots.length} available</span>
            <span className="inline-flex items-center gap-1.5 rounded border border-line bg-surface px-2 py-1 text-ink/75"><span aria-hidden className="size-2 rounded-full bg-ink/60" />{bookedSlots} booked</span>
          </div>
        </div>
        {(slots ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No upcoming slots.</p> : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {(slots ?? []).slice(0, 12).map((s) => (
              <li key={s.id} className={`rounded-md border px-3 py-2 text-sm ${s.is_booked ? "border-line bg-surface text-muted-foreground" : "border-emerald/30 bg-card"}`}>
                <p className="font-semibold">{fmtDate(s.starts_at, tz)}</p>
                <p className="text-xs">{fmtTime(s.starts_at, tz)} · {s.is_booked ? "Booked" : "Available"}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div>
        <SectionLabel>Upcoming appointments</SectionLabel>
        <div className="space-y-2">
          {upcoming.map((a) => (
            <div key={a.id} className="flex flex-col gap-3 rounded-lg bg-card p-4 border border-line transition-colors duration-200 hover:bg-paper sm:flex-row sm:items-center">
              <div className="grid size-12 shrink-0 place-items-center rounded-md bg-paper text-center border border-line">
                <div>
                  <p className="font-display text-sm font-semibold leading-none">{a.date.split(", ")[1]}</p>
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
                <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">{a.source}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6">
        <SectionLabel>Completed</SectionLabel>
        <div className="space-y-2">
          {completed.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-lg bg-card p-4 opacity-70 border border-line">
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
