// Channel-independent canonical conversation state (pure, client-safe types + merge logic).
// Every channel adapter (simulator today; web chat, SMS, email, voice later) feeds the same core.
import { z } from "zod";

export const CHANNELS = ["simulator", "web_chat", "sms", "email", "voice"] as const;
export type Channel = (typeof CHANNELS)[number];

/** Where a fact came from. Only "customer" facts may drive booking; "ai_inferred" are never authoritative. */
export type FactSource = "customer" | "ai_inferred" | "system";
export type Fact = { value: string | number | boolean | null; source: FactSource; at: string; previous?: string | number | boolean | null };
export type Correction = { field: string; from: string | number | null; to: string | number | null; at: string };

export type Offered = { id: string; startsAt: string; label: string };
export type Booked = {
  appointmentId: string; refCode: string; label: string;
  startsAt?: string | undefined; endsAt?: string | undefined; service?: string | undefined; address?: string | undefined;
};
export type Phase = "collecting" | "offering_slots" | "booked" | "escalated";

export type ConvState = {
  version: number; channel: Channel;
  // Customer
  name: string | null; phone: string | null; email: string | null;
  address: string | null; addressConfirmed: boolean; addressProvided: boolean; zip: string | null;
  // Request
  problem: string | null; service: string | null; serviceUnlisted: string | null;
  indoorF: number | null; outdoorF: number | null; indoorRaw: string | null; outdoorRaw: string | null;
  customerUrgency: string | null;
  // Scheduling
  wantsBooking: boolean; preferredDate: string | null; offered: Offered[];
  bookingBlocked: string | null; booked: Booked | null;
  // Escalation (sticky for the conversation)
  escalated: boolean; escalation: { ruleId: string | null; reason: string; priority: string; rulePriority?: number; safety?: boolean } | null;
  escalationId: string | null; escalationIds?: string[]; aiFailEscalationId: string | null;
  // Conversation
  leadId: string | null; turns: number; phase: Phase;
  facts: Record<string, Fact>; corrections: Correction[]; missing: string[]; awaiting: string[];
};

export const emptyState = (channel: Channel = "simulator"): ConvState => ({
  version: 0, channel,
  name: null, phone: null, email: null, address: null, addressConfirmed: false, addressProvided: false, zip: null,
  problem: null, service: null, serviceUnlisted: null, indoorF: null, outdoorF: null, indoorRaw: null, outdoorRaw: null,
  customerUrgency: null, wantsBooking: false, preferredDate: null, offered: [], bookingBlocked: null, booked: null,
  escalated: false, escalation: null, escalationId: null, escalationIds: [], aiFailEscalationId: null,
  leadId: null, turns: 0, phase: "collecting", facts: {}, corrections: [], missing: [], awaiting: [],
});

/** Load stored state, tolerating older simulator records (missing fields get defaults). */
export function loadState(raw: unknown, channel: Channel): ConvState {
  const s = { ...emptyState(channel), ...(raw && typeof raw === "object" ? (raw as Partial<ConvState>) : {}) };
  s.facts = s.facts ?? {}; s.corrections = s.corrections ?? []; s.escalationIds = s.escalationIds ?? (s.escalationId ? [s.escalationId] : []);
  s.version = typeof s.version === "number" ? s.version : 0;
  return s;
}

// ---------- AI extraction contract ----------
export const extractionZ = z.object({
  name: z.string().max(120).nullable(), phone: z.string().max(40).nullable(), email: z.string().max(200).nullable(),
  address: z.string().max(300).nullable(),
  zip: z.string().max(20).nullable(), problem: z.string().max(400).nullable(), service: z.string().max(200).nullable(),
  service_unlisted: z.string().max(200).nullable(), indoor_temp_value: z.number().min(-80).max(200).nullable(),
  indoor_temp_unit: z.enum(["F", "C"]).nullable(), outdoor_temp_value: z.number().min(-80).max(200).nullable(),
  outdoor_temp_unit: z.enum(["F", "C"]).nullable(), customer_urgency: z.enum(["low", "normal", "high", "urgent"]).nullable(),
  wants_booking: z.boolean(), wants_next_available: z.boolean(), preferred_date: z.string().max(20).nullable(), slot_choice: z.number().int().nullable(),
  requested_time_text: z.string().max(200).nullable(), asks_price: z.boolean(), asks_discount: z.boolean(), asks_rule_override: z.boolean(),
});
export type Extraction = z.infer<typeof extractionZ>;

/** Blank extraction (useful for deterministic tests and fallbacks). */
export const blankExtraction = (over: Partial<Extraction> = {}): Extraction => ({
  name: null, phone: null, email: null, address: null, zip: null, problem: null, service: null, service_unlisted: null,
  indoor_temp_value: null, indoor_temp_unit: null, outdoor_temp_value: null, outdoor_temp_unit: null, customer_urgency: null,
  wants_booking: false, wants_next_available: false, preferred_date: null, slot_choice: null, requested_time_text: null,
  asks_price: false, asks_discount: false, asks_rule_override: false, ...over,
});

// ---------- Literal verification: was this fact actually typed by the customer? ----------
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const digits = (s: string) => s.replace(/\D/g, "");

export function verifyPhone(v: string, customerText: string) {
  const d = digits(v);
  return d.length >= 10 && d.length <= 15 && digits(customerText).includes(d.slice(-10));
}
export function verifyName(v: string, customerText: string) {
  const toks = norm(v).split(" ").filter(Boolean);
  const text = ` ${norm(customerText)} `;
  return toks.length > 0 && toks.every((t) => text.includes(` ${t} `));
}
export function verifyEmail(v: string, customerText: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && customerText.toLowerCase().includes(v.toLowerCase());
}
/** An address counts only when it has a house number + street words that the customer literally typed. */
export function verifyAddress(v: string, customerText: string) {
  const m = /^\s*(\d{1,6}[a-z]?)\s+(.+)$/i.exec(v);
  if (!m) return false;
  const text = ` ${norm(customerText)} `;
  const words = norm(m[2]!).split(" ").filter((w) => w.length > 1 && !/^\d{5}$/.test(w));
  return text.includes(` ${norm(m[1]!)} `) && words.length > 0 && words.slice(0, 2).every((w) => text.includes(` ${w} `));
}
export function verifyNumber(v: number, customerText: string) {
  return new RegExp(`(^|[^\\d.])${String(v).replace(".", "\\.")}([^\\d]|$)`).test(customerText);
}

export const toF = (v: number | null, u: "F" | "C" | null) => (v == null || u == null ? null : u === "C" ? Math.round((v * 9 / 5 + 32) * 10) / 10 : v);

/**
 * Merge one extraction into the canonical state. Customer-verified values win and replace older values
 * (recorded as corrections); AI values that the customer never typed are kept only as "ai_inferred" facts
 * and never become current customer data.
 */
export function mergeExtraction(state: ConvState, ex: Extraction, customerText: string, serviceNames: string[], at: string): ConvState {
  const s: ConvState = { ...state, facts: { ...state.facts }, corrections: [...state.corrections] };
  const set = (field: keyof ConvState & string, value: string | number | null, source: FactSource) => {
    if (value == null || value === "") return;
    const prev = s.facts[field];
    if (source === "customer") {
      const cur = s[field] as unknown as string | number | null;
      if (cur != null && cur !== value) s.corrections.push({ field, from: cur, to: value, at });
      (s as Record<string, unknown>)[field] = value;
    }
    if (!prev || prev.value !== value || prev.source !== source) s.facts[field] = { value, source, at, ...(prev && prev.value !== value ? { previous: prev.value } : {}) };
  };
  if (ex.name) set("name", ex.name.trim(), verifyName(ex.name, customerText) ? "customer" : "ai_inferred");
  if (ex.phone) set("phone", ex.phone.trim(), verifyPhone(ex.phone, customerText) ? "customer" : "ai_inferred");
  if (ex.email) set("email", ex.email.trim(), verifyEmail(ex.email.trim(), customerText) ? "customer" : "ai_inferred");
  if (ex.address) {
    const ok = verifyAddress(ex.address, customerText);
    set("address", ex.address.trim().slice(0, 300), ok ? "customer" : "ai_inferred");
    if (ok) { s.addressConfirmed = true; s.addressProvided = true; }
  }
  if (ex.zip) { const z5 = /\b(\d{5})\b/.exec(ex.zip)?.[1]; if (z5) set("zip", z5, customerText.includes(z5) ? "customer" : "ai_inferred"); }
  if (ex.problem) { s.problem = ex.problem; s.facts["problem"] = { value: ex.problem, source: "ai_inferred", at }; }
  if (ex.service && serviceNames.includes(ex.service)) {
    if (s.service && s.service !== ex.service) s.corrections.push({ field: "service", from: s.service, to: ex.service, at });
    s.service = ex.service; s.facts["service"] = { value: ex.service, source: "ai_inferred", at };
  }
  s.serviceUnlisted = ex.service_unlisted ?? (ex.service && !serviceNames.includes(ex.service) ? ex.service : s.serviceUnlisted);
  for (const loc of ["indoor", "outdoor"] as const) {
    const v = ex[`${loc}_temp_value`], u = ex[`${loc}_temp_unit`];
    const f = toF(v, u);
    if (f == null || v == null) continue;
    // A temperature is used only if the number literally appears in what the customer wrote.
    const src: FactSource = verifyNumber(v, customerText) ? "customer" : "ai_inferred";
    if (src === "customer") {
      const key = loc === "indoor" ? "indoorF" : "outdoorF";
      if (s[key] != null && s[key] !== f) s.corrections.push({ field: key, from: s[key], to: f, at });
      s[key] = f; s[loc === "indoor" ? "indoorRaw" : "outdoorRaw"] = `${v}°${u}`;
    }
    s.facts[`${loc}Temp`] = { value: `${v}°${u}`, source: src, at };
  }
  s.customerUrgency = ex.customer_urgency ?? s.customerUrgency;
  s.wantsBooking = s.wantsBooking || ex.wants_booking || ex.wants_next_available;
  if (ex.preferred_date && /^\d{4}-\d{2}-\d{2}$/.test(ex.preferred_date)) s.preferredDate = ex.preferred_date;
  return s;
}

/** Facts still required before the deterministic booking function may be called. */
export function missingForBooking(s: ConvState, serviceFound: boolean, inArea: boolean): string[] {
  const m: string[] = [];
  if (!serviceFound) m.push("service");
  if (!s.zip || !inArea) m.push("zip");
  if (!s.name) m.push("name");
  if (!s.phone) m.push("phone");
  if (!s.address || !s.addressConfirmed) m.push("service address");
  return m;
}
