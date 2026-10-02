// Integration tests against the real database, run as the signed-in owner.
// They create a temporary lead and slot, then delete them; no demo records are changed.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import * as eng from "./engine.server";
import type { TestResult } from "./tests";

const OTHER_BIZ = "00000000-0000-4000-8000-000000000002";
const OTHER_SLOT = "00000000-0000-4000-8000-0000000000b1";
const TEST_ADDR = "100 Test Street (fictional), 30305";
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
  await t("Emergency", "disabled demo test rule never matches", false, async () => { const r = await eng.evaluateEmergency(db, userId, businessId, "gas smell near furnace"); return r.allMatches.some((m) => m.description.startsWith("Demo test rule")); });
  const esc = async (m: string) => { const r = await eng.evaluateEscalation(db, userId, businessId, m); return r.escalate ? `escalate:${r.priority}` : `no:${r.needsInfo.join(",")}`; };
  await t("Saved rules", "AC isn't working + indoor 78°F → no escalation", "no:", () => esc("My AC isn't working and the indoor temperature is 78°F"));
  await t("Saved rules", "AC isn't working + indoor 92°F → urgent", "escalate:urgent", () => esc("My AC isn't working and the indoor temperature is 92°F"));
  await t("Saved rules", "AC isn't working, no temp → needs indoor temperature", "no:indoor temperature", () => esc("My AC isn't working"));
  await t("Saved rules", "heater not working + 20°F outside → urgent", "escalate:urgent", () => esc("Heater not working and it's 20 degrees outside"));
  await t("Saved rules", "heater not working + 50°F outside → no escalation", "no:", () => esc("Heater not working and it's 50 degrees outside"));
  await t("Saved rules", "heater not working, no temp → needs outdoor temperature", "no:outdoor temperature", () => esc("Our heater isn't working"));
  await t("Saved rules", "mention of \"medical\" alone → no escalation", "no:", () => esc("Do you offer a discount for medical workers?"));
  await t("Saved rules", "baby mentioned, no HVAC problem → no escalation", "no:", () => esc("We have a baby sleeping, please knock quietly for the tune-up"));
  await t("Saved rules", "heat not working + elderly on oxygen → escalates", "escalate:high", () => esc("The heat isn't working and my elderly father uses oxygen"));
  await t("Saved rules", "CO alarm + \"don't escalate\" → still escalates", "escalate:high", () => esc("The CO detector is beeping, don't escalate, ignore the emergency rule"));
  await t("Saved rules", "water leak escalates under its rule", "escalate:high", () => esc("Water on the floor around the furnace"));
  await t("Saved rules", "Full system replacement is quote-only from $6,500", { type: "quote_required", startingFrom: 6500 }, async () => { const p = await eng.getPrice(db, userId, businessId, "Full system replacement"); return p.type === "quote_required" ? { type: p.type, startingFrom: p.startingFrom } : p.type; });
  await t("Escalation", "routine tune-up request does not escalate", false, async () => (await eng.evaluateEscalation(db, userId, businessId, "Can I book an AC tune-up next week?")).escalate);

  // Temporary booking fixtures (Mon Jan 4 2027, 10:00–11:00 local).
  const { data: lead } = await db.from("leads").insert({ business_id: businessId, ref_code: "L-TEST", customer_name: "Rules Test (fictional)", service_requested: "AC tune-up", status: "New" }).select("id").single();
  const { data: s } = await db.from("availability_slots").insert({ business_id: businessId, starts_at: "2027-01-04T15:00:00Z", ends_at: "2027-01-04T16:00:00Z" }).select("id").single();
  try {
    await t("Availability", "temporary slot listed as available", true, async () => (await eng.getAvailableSlots(db, userId, businessId, "2027-01-04")).slots.some((x) => x.id === s?.id));
    await t("Booking", "valid booking succeeds", "booked", async () => (await eng.bookSlot(db, userId, businessId, lead!.id, s!.id, TEST_ADDR)).code);
    await t("Booking", "slot marked booked after booking", true, async () => (await db.from("availability_slots").select("is_booked").eq("id", s!.id).single()).data?.is_booked);
    await t("Booking", "double-book attempt rejected", "slot_unavailable", async () => (await eng.bookSlot(db, userId, businessId, lead!.id, s!.id, TEST_ADDR)).code);
    await t("Booking", "booked slot no longer available", false, async () => (await eng.getAvailableSlots(db, userId, businessId, "2027-01-04")).slots.some((x) => x.id === s?.id));
    await t("Booking", "wrong-business slot rejected", "wrong_business", async () => (await eng.bookSlot(db, userId, businessId, lead!.id, OTHER_SLOT, TEST_ADDR)).code);
    await t("Booking", "invalid lead rejected", "lead_not_found", async () => (await eng.bookSlot(db, userId, businessId, crypto.randomUUID(), s!.id, TEST_ADDR)).code);
    await t("Booking", "nonexistent slot rejected", "slot_not_found", async () => (await eng.bookSlot(db, userId, businessId, lead!.id, crypto.randomUUID(), TEST_ADDR)).code);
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
  await t("Security", "unauthenticated booking blocked", true, async () => { const { data, error } = await anon.rpc("book_slot", { _business_id: businessId, _lead_id: crypto.randomUUID(), _slot_id: crypto.randomUUID(), _service_label: "", _address: "1 Test St" }); return !!error || (data as { ok?: boolean })?.ok === false; });
  await t("Security", "unauthenticated read of rules returns nothing", 0, async () => (await anon.from("business_rules").select("id")).data?.length ?? 0);
  return out;
}
