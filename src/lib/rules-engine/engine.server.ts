// Server-only: loads authoritative business data through the caller's RLS-scoped
// client, runs the deterministic core, and writes an audit record per decision.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import * as core from "./core";

export type Db = SupabaseClient<Database>;

async function loadBusiness(db: Db, businessId: string) {
  const { data, error } = await db.from("businesses").select("id, timezone, business_hours, service_area_zips").eq("id", businessId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Business not found or access denied");
  return data;
}

export async function audit(db: Db, userId: string, businessId: string, decision: string, input: Record<string, unknown>, result: Record<string, unknown>, entity?: { type: string; id: string | null }) {
  const { error } = await db.from("audit_log").insert({
    business_id: businessId, actor_user_id: userId, action: `rules_${decision}`,
    entity_type: entity?.type ?? "rules_engine", entity_id: entity?.id ?? null,
    details: { decision, input, result } as unknown as Json,
  });
  if (error) console.error("[rules-engine] audit failed", error.message);
}

// Never store customer free text in the audit log; keep only its length.
const msgSummary = (m: string) => ({ message_length: m.length });

export async function checkServiceArea(db: Db, userId: string, businessId: string, zip: string) {
  const b = await loadBusiness(db, businessId);
  const r = core.checkServiceAreaCore(b.service_area_zips, zip);
  await audit(db, userId, businessId, "service_area", { zip: r.zip }, r);
  return r;
}

export async function checkBusinessHours(db: Db, userId: string, businessId: string, dateTime: string) {
  const b = await loadBusiness(db, businessId);
  const r = core.checkBusinessHoursCore(b.business_hours, b.timezone, dateTime);
  await audit(db, userId, businessId, "business_hours", { dateTime }, r);
  return r;
}

async function loadServices(db: Db, businessId: string) {
  const { data, error } = await db.from("services").select("id, name, price_label, base_price, price_max, requires_quote, duration_minutes, is_active, description").eq("business_id", businessId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((s) => ({ ...s, base_price: s.base_price == null ? null : Number(s.base_price), price_max: s.price_max == null ? null : Number(s.price_max) }));
}

export async function getService(db: Db, userId: string, businessId: string, serviceName: string) {
  await loadBusiness(db, businessId);
  const r = core.getServiceCore(await loadServices(db, businessId), serviceName);
  await audit(db, userId, businessId, "service_lookup", { serviceName }, r, { type: "service", id: r.found ? r.service.id : null });
  return r;
}

export async function getPrice(db: Db, userId: string, businessId: string, serviceName: string) {
  await loadBusiness(db, businessId);
  const r = core.getPriceCore(await loadServices(db, businessId), serviceName);
  await audit(db, userId, businessId, "price", { serviceName }, r, { type: "service", id: "serviceId" in r ? r.serviceId : null });
  return r;
}

async function loadRules(db: Db, businessId: string) {
  const { data, error } = await db.from("business_rules").select("id, rule_type, description, priority, is_active, keywords, action, condition_type, condition_value, context_keywords").eq("business_id", businessId);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function evaluateEmergency(db: Db, userId: string, businessId: string, message: string) {
  await loadBusiness(db, businessId);
  const r = core.evaluateEmergencyCore(await loadRules(db, businessId), message);
  await audit(db, userId, businessId, "emergency", msgSummary(message),
    { emergency: r.emergency, reason: r.reason, rule_id: r.emergency ? r.rule.ruleId : null, matched: r.emergency ? r.rule.matched : [], unconfirmed_rule_ids: r.unconfirmed.map((u) => u.ruleId) },
    { type: "business_rule", id: r.emergency ? r.rule.ruleId : null });
  return r;
}

export async function evaluateEscalation(db: Db, userId: string, businessId: string, message: string) {
  await loadBusiness(db, businessId);
  const r = core.evaluateEscalationCore(await loadRules(db, businessId), message);
  await audit(db, userId, businessId, "escalation", msgSummary(message), r, { type: "business_rule", id: r.ruleId });
  return r;
}

// Practice (simulator) and real bookings never block each other: each mode only sees its own appointments.
async function loadAppts(db: Db, businessId: string, practice = false) {
  const { data, error } = await db.from("appointments").select("starts_at, ends_at, status, slot_id").eq("business_id", businessId).eq("is_simulation", practice);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getAvailableSlots(db: Db, userId: string, businessId: string, date: string, now?: Date, practice = false) {
  const b = await loadBusiness(db, businessId);
  const { data: slots, error } = await db.from("availability_slots").select("id, business_id, starts_at, ends_at, is_booked").eq("business_id", businessId).eq("is_simulation", practice);
  if (error) throw new Error(error.message);
  const r = core.getAvailableSlotsCore({ slots: slots ?? [], appts: await loadAppts(db, businessId, practice), hours: b.business_hours, tz: b.timezone, businessId, date, now });
  await audit(db, userId, businessId, "availability", { date }, { ok: r.ok, count: r.slots.length, slot_ids: r.slots.map((s) => s.id), reason: r.reason });
  return r;
}

/** Server-only: creates a practice slot through the trusted connection (clients cannot insert practice slots). */
export async function insertPracticeSlot(businessId: string, startsAt: string, endsAt: string): Promise<string> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("availability_slots").insert({ business_id: businessId, starts_at: startsAt, ends_at: endsAt, is_simulation: true }).select("id").single();
  if (error) throw new Error(`practice slot insert: ${error.message}`);
  return data.id;
}

/**
 * Mirrors the business's open real slots on `date` as practice copies so the simulator can book without
 * touching real availability. Real slots are only read (through the caller's RLS-scoped client, which also
 * proves membership); copies are written only by the trusted server connection and only once per time.
 */
export async function ensurePracticeSlots(db: Db, businessId: string, date: string) {
  const b = await loadBusiness(db, businessId);
  const from = new Date(`${date}T00:00:00Z`); const lo = new Date(from.getTime() - 86400000).toISOString(); const hi = new Date(from.getTime() + 2 * 86400000).toISOString();
  const [real, prac] = await Promise.all([
    db.from("availability_slots").select("starts_at, ends_at").eq("business_id", b.id).eq("is_simulation", false).eq("is_booked", false).gte("starts_at", lo).lt("starts_at", hi),
    db.from("availability_slots").select("starts_at, ends_at").eq("business_id", b.id).eq("is_simulation", true).gte("starts_at", lo).lt("starts_at", hi),
  ]);
  if (real.error) throw new Error(real.error.message);
  if (prac.error) throw new Error(prac.error.message);
  const key = (s: { starts_at: string; ends_at: string }) => `${new Date(s.starts_at).getTime()}|${new Date(s.ends_at).getTime()}`;
  const have = new Set((prac.data ?? []).map(key));
  for (const s of real.data ?? []) if (!have.has(key(s))) { have.add(key(s)); await insertPracticeSlot(b.id, s.starts_at, s.ends_at); }
}

export type BookResult = { ok: boolean; code: string; reason: string; appointmentId?: string; refCode?: string; startsAt?: string; endsAt?: string; serviceLabel?: string; address?: string };

/** Books through the atomic `book_slot` DB function. A customer-provided service address is mandatory. */
export async function bookSlot(db: Db, userId: string, businessId: string, leadId: string, slotId: string, address: string): Promise<BookResult> {
  const b = await loadBusiness(db, businessId);
  if (typeof address !== "string" || address.trim().length < 5) {
    const r = { ok: false, code: "address_required", reason: "A customer-provided service address is required before booking" };
    await audit(db, userId, businessId, "book_slot_rejected", { lead_id: leadId, slot_id: slotId }, r, { type: "availability_slot", id: slotId });
    return r;
  }
  const [{ data: slot }, { data: lead }] = await Promise.all([
    db.from("availability_slots").select("id, business_id, starts_at, ends_at, is_booked, is_simulation").eq("id", slotId).maybeSingle(),
    db.from("leads").select("id, service_requested").eq("id", leadId).eq("business_id", businessId).maybeSingle(),
  ]);
  // A slot invisible under RLS may still exist in another business; the DB function distinguishes that.
  if (slot) {
    const pre = core.validateBookingCore({ slot, businessId, leadExists: !!lead, hours: b.business_hours, tz: b.timezone, appts: await loadAppts(db, businessId, slot.is_simulation) });
    if (!pre.ok) {
      await audit(db, userId, businessId, "book_slot_rejected", { lead_id: leadId, slot_id: slotId }, pre, { type: "availability_slot", id: slotId });
      return pre;
    }
  }
  const { data, error } = await db.rpc("book_slot", { _business_id: businessId, _lead_id: leadId, _slot_id: slotId, _service_label: lead?.service_requested ?? "", _address: address.trim() });
  if (error) {
    console.error("[rules-engine] book_slot rpc error", error.code, error.message);
    const r = { ok: false, code: error.code === "23505" ? "slot_unavailable" : "error", reason: error.code === "23505" ? "Slot is already booked" : "Booking failed" };
    await audit(db, userId, businessId, "book_slot_rejected", { lead_id: leadId, slot_id: slotId }, r);
    return r;
  }
  const r = data as unknown as BookResult;
  if (!r.ok) await audit(db, userId, businessId, "book_slot_rejected", { lead_id: leadId, slot_id: slotId }, r);
  return r;
}
