// Integration tests against the real database, run as the signed-in owner.
// They create a temporary lead and slot, then delete them; no demo records are changed.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import * as eng from "./engine.server";
import type { TestResult } from "./tests";

const OTHER_BIZ = "00000000-0000-4000-8000-000000000002";
const OTHER_SLOT = "00000000-0000-4000-8000-0000000000b1";
const show = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

export async function runLiveTests(db: eng.Db, userId: string, businessId: string): Promise<TestResult[]> {
  const out: TestResult[] = [];
  const t = async (category: string, name: string, expected: unknown, fn: () => Promise<unknown>) => {
    let actual: unknown;
    try { actual = await fn(); } catch (e) { actual = `threw: ${(e as Error).message}`; }
    out.push({ category: `Live · ${category}`, name, passed: show(actual) === show(expected), expected: show(expected), actual: show(actual) });
  };

  await t("Service area", "saved ZIP 30305 allowed", true, async () => (await eng.checkServiceArea(db, userId, businessId, "30305")).allowed);
  await t("Service area", "ZIP 99999 rejected", false, async () => (await eng.checkServiceArea(db, userId, businessId, "99999")).allowed);
  await t("Business hours", "Sunday noon closed per saved hours", false, async () => (await eng.checkBusinessHours(db, userId, businessId, "2026-10-04T16:00:00Z")).open);
  await t("Business hours", "Monday 10:00 local open per saved hours", true, async () => (await eng.checkBusinessHours(db, userId, businessId, "2026-10-05T14:00:00Z")).open);
  await t("Price", "AC tune-up stored fixed price", { type: "fixed", amount: 129 }, async () => { const p = await eng.getPrice(db, userId, businessId, "AC tune-up"); return { type: p.type, amount: p.type === "fixed" ? p.amount : null }; });
  await t("Price", "Duct cleaning stored range", { min: 450, max: 520 }, async () => { const p = await eng.getPrice(db, userId, businessId, "Duct cleaning"); return p.type === "range" ? { min: p.min, max: p.max } : p.type; });
  await t("Price", "discount demand gets no price", "unavailable", async () => (await eng.getPrice(db, userId, businessId, "Give me a 50% discount")).type);
  await t("Emergency", "gas smell matches saved rule", "Gas smell or carbon monoxide alarm", async () => { const r = await eng.evaluateEmergency(db, userId, businessId, "I smell gas near the furnace"); return r.emergency ? r.rule.description : null; });
  await t("Emergency", "disabled demo test rule never matches alone", false, async () => (await eng.evaluateEmergency(db, userId, businessId, "gas smell near furnace")).emergency ? (await eng.evaluateEmergency(db, userId, businessId, "gas smell near furnace")).allMatches.some((m) => m.description.startsWith("Demo test rule")) : false);
  await t("Escalation", "routine tune-up request does not escalate", false, async () => (await eng.evaluateEscalation(db, userId, businessId, "Can I book an AC tune-up next week?")).escalate);

  // Temporary booking fixtures (Mon Jan 4 2027, 10:00–11:00 local).
  const { data: lead } = await db.from("leads").insert({ business_id: businessId, ref_code: "L-TEST", customer_name: "Rules Test (fictional)", service_requested: "AC tune-up", status: "New" }).select("id").single();
  const { data: s } = await db.from("availability_slots").insert({ business_id: businessId, starts_at: "2027-01-04T15:00:00Z", ends_at: "2027-01-04T16:00:00Z" }).select("id").single();
  try {
    await t("Availability", "temporary slot listed as available", true, async () => (await eng.getAvailableSlots(db, userId, businessId, "2027-01-04")).slots.some((x) => x.id === s?.id));
    await t("Booking", "valid booking succeeds", "booked", async () => (await eng.bookSlot(db, userId, businessId, lead!.id, s!.id)).code);
    await t("Booking", "slot marked booked after booking", true, async () => (await db.from("availability_slots").select("is_booked").eq("id", s!.id).single()).data?.is_booked);
    await t("Booking", "double-book attempt rejected", "slot_unavailable", async () => (await eng.bookSlot(db, userId, businessId, lead!.id, s!.id)).code);
    await t("Booking", "booked slot no longer available", false, async () => (await eng.getAvailableSlots(db, userId, businessId, "2027-01-04")).slots.some((x) => x.id === s?.id));
    await t("Booking", "wrong-business slot rejected", "wrong_business", async () => (await eng.bookSlot(db, userId, businessId, lead!.id, OTHER_SLOT)).code);
    await t("Booking", "invalid lead rejected", "lead_not_found", async () => (await eng.bookSlot(db, userId, businessId, crypto.randomUUID(), s!.id)).code);
    await t("Booking", "nonexistent slot rejected", "slot_not_found", async () => (await eng.bookSlot(db, userId, businessId, lead!.id, crypto.randomUUID())).code);
    await t("Audit", "booking wrote an audit entry", true, async () => ((await db.from("audit_log").select("id").eq("action", "rules_book_slot").eq("business_id", businessId).order("created_at", { ascending: false }).limit(1)).data?.length ?? 0) > 0);
  } finally {
    if (s) { await db.from("appointments").delete().eq("slot_id", s.id); await db.from("availability_slots").delete().eq("id", s.id); }
    if (lead) await db.from("leads").delete().eq("id", lead.id);
  }

  // Security / isolation
  await t("Security", "business A cannot read business B's rules", 0, async () => (await db.from("business_rules").select("id").eq("business_id", OTHER_BIZ)).data?.length ?? -1);
  await t("Security", "business A cannot modify business B's services", 0, async () => (await db.from("services").update({ base_price: 1 }).eq("business_id", OTHER_BIZ).select("id")).data?.length ?? 0);
  await t("Security", "engine refuses another business's id", "threw: Business not found or access denied", async () => (await eng.checkServiceArea(db, userId, OTHER_BIZ, "30305")).allowed);
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  const anon = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (i, init) => { const h = new Headers(init?.headers); if (h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(i, { ...init, headers: h }); } },
  });
  await t("Security", "unauthenticated booking blocked", true, async () => { const { data, error } = await anon.rpc("book_slot", { _business_id: businessId, _lead_id: crypto.randomUUID(), _slot_id: crypto.randomUUID(), _service_label: "" }); return !!error || (data as { ok?: boolean })?.ok === false; });
  await t("Security", "unauthenticated read of rules returns nothing", 0, async () => (await anon.from("business_rules").select("id")).data?.length ?? 0);
  return out;
}
