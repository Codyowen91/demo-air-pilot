import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Card, SectionLabel } from "@/components/ops";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useBusiness } from "@/hooks/use-business";
import { rulesQuery, servicesQuery } from "@/lib/business-data";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — AI Business Command Center" },
      { name: "description", content: "Configure Demo Air HVAC business info, service area, services, pricing, hours, and emergency rules." },
      { property: "og:title", content: "Settings — AI Business Command Center" },
      { property: "og:description", content: "Configure Demo Air HVAC business info, service area, services, pricing, hours, and emergency rules." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function Field({ label, value, name }: { label: string; value: string; name: string }) {
  return (
    <label className="block">
      <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">{label}</span>
      <input
        name={name}
        defaultValue={value}
        className="mt-1 w-full rounded-xl bg-paper px-3 py-2 text-sm ring-1 ring-line outline-none transition-shadow duration-200 focus:ring-2 focus:ring-brand"
      />
    </label>
  );
}

function SettingsPage() {
  const business = useBusiness();
  const qc = useQueryClient();
  const { data: services } = useSuspenseQuery(servicesQuery(business.id));
  const { data: rules } = useSuspenseQuery(rulesQuery(business.id));
  const hours = (Array.isArray(business.business_hours) ? business.business_hours : []) as Array<{ day: string; time: string }>;
  const [status, setStatus] = useState<string | null>(null);
  const businessSettings = {
    name: business.name, phone: business.phone ?? "", email: business.email ?? "", address: business.address ?? "",
    serviceArea: business.service_area_zips, services: services.map((s) => ({ name: s.name, price: s.price_label })),
    hours, emergencies: rules.filter((r) => r.rule_type === "emergency").map((r) => r.description),
  };
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const patch = {
      name: String(f.get("name") ?? "").trim() || business.name,
      phone: String(f.get("phone") ?? ""), email: String(f.get("email") ?? ""), address: String(f.get("address") ?? ""),
      updated_at: new Date().toISOString(),
    };
    setStatus("Saving…");
    const { data, error } = await supabase.from("businesses").update(patch).eq("id", business.id).select("id");
    if (error || !data?.length) return setStatus(error?.message ?? "Only the owner can change business details.");
    const { data: u } = await supabase.auth.getUser();
    await supabase.from("audit_log").insert({ business_id: business.id, actor_user_id: u.user?.id ?? null, action: "business_updated", entity_type: "business", entity_id: business.id, details: patch });
    await qc.invalidateQueries({ queryKey: ["business"] });
    setStatus("Saved");
  }
  return (
    <AppShell>
      <form onSubmit={save}>
      <div className="animate-rise">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-brand">Configuration</p>
        <h1 className="mt-1 font-display text-[30px] font-black leading-[0.95] tracking-tight md:text-4xl">Settings</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          What the AI receptionist knows about your business
        </p>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionLabel>Business information</SectionLabel>
          <div className="space-y-3">
            <Field name="name" label="Business name" value={businessSettings.name} />
            <Field name="phone" label="Phone" value={businessSettings.phone} />
            <Field name="email" label="Email" value={businessSettings.email} />
            <Field name="address" label="Address" value={businessSettings.address} />
          </div>
        </Card>

        <Card>
          <SectionLabel>Service area (ZIP codes)</SectionLabel>
          <div className="flex flex-wrap gap-2">
            {businessSettings.serviceArea.map((zip) => (
              <span key={zip} className="rounded-full bg-paper px-3 py-1.5 font-mono text-xs ring-1 ring-line">
                {zip}
              </span>
            ))}
          </div>
          <button type="button" className="mt-4 rounded-full bg-ink px-4 py-2 font-display text-xs font-bold text-paper transition-colors duration-200 hover:bg-ink/85">
            + Add ZIP
          </button>
        </Card>

        <Card>
          <SectionLabel>Services & approved pricing</SectionLabel>
          <div className="divide-y divide-line">
            {businessSettings.services.map((s) => (
              <div key={s.name} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <p className="text-sm font-medium">{s.name}</p>
                <p className="shrink-0 font-mono text-[11px] text-muted-foreground">{s.price}</p>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <SectionLabel>Business hours</SectionLabel>
            <div className="divide-y divide-line">
              {businessSettings.hours.map((h) => (
                <div key={h.day} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium">{h.day}</p>
                  <p className="shrink-0 font-mono text-[11px] text-muted-foreground">{h.time}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <SectionLabel>Emergency situations</SectionLabel>
            <p className="mb-3 text-xs text-muted-foreground">
              The AI escalates immediately when a caller mentions any of these:
            </p>
            <ul className="space-y-2">
              {businessSettings.emergencies.map((e) => (
                <li key={e} className="flex items-start gap-2.5 text-sm">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-tomato" />
                  {e}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-end gap-3">
        {status && <span className="font-mono text-xs text-muted-foreground">{status}</span>}
        <button type="submit" className="rounded-full bg-brand px-6 py-2.5 font-display text-sm font-bold text-white transition-colors duration-200 hover:bg-brand-deep">
          Save changes
        </button>
      </div>
      </form>
    </AppShell>
  );
}
