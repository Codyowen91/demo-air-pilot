// Deterministic rules engine core. Pure functions only: no I/O, no AI, no randomness.
// Every decision is derived exclusively from stored business data passed in.

export type DayHours = { day: string; open: string; close: string; closed: boolean };
export type ServiceRow = {
  id: string; name: string; price_label: string; base_price: number | null; price_max: number | null;
  requires_quote: boolean; duration_minutes: number | null; is_active: boolean; description: string | null;
};
export type RuleRow = { id: string; rule_type: string; description: string; priority: number; is_active: boolean; keywords: string[]; action: string; condition_type?: string; condition_value?: number | null; context_keywords?: string[] };
export type SlotRow = { id: string; business_id: string; starts_at: string; ends_at: string; is_booked: boolean };
export type ApptRow = { starts_at: string; ends_at: string; status: string; slot_id: string | null };

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// ---------- Service area ----------
export type ZipResult =
  | { allowed: true; zip: string; reason: string }
  | { allowed: false; zip: string | null; code: "invalid_zip" | "outside_area"; reason: string };

export function normalizeZip(input: unknown): string | null {
  if (typeof input !== "string" && typeof input !== "number") return null;
  const s = String(input).trim();
  const m = /^(\d{5})(?:-\d{4})?$/.exec(s);
  return m?.[1] ?? null;
}

export function checkServiceAreaCore(zips: string[], zipInput: unknown): ZipResult {
  const zip = normalizeZip(zipInput);
  if (!zip) return { allowed: false, zip: null, code: "invalid_zip", reason: "ZIP code is blank or malformed (expected 5 digits)" };
  const set = new Set(zips.map((z) => normalizeZip(z)).filter(Boolean));
  return set.has(zip)
    ? { allowed: true, zip, reason: "ZIP code is in the business service area" }
    : { allowed: false, zip, code: "outside_area", reason: "ZIP code is not in the business service area" };
}

// ---------- Business hours ----------
export function normalizeHours(raw: unknown): DayHours[] {
  const arr = Array.isArray(raw) ? (raw as Array<Record<string, unknown>>) : [];
  return DAYS.map((day) => {
    const h = arr.find((x) => x["day"] === day);
    const valid = h && typeof h["open"] === "string" && typeof h["close"] === "string";
    // A day with no stored hours is treated as closed — never invented.
    return valid ? { day, open: h["open"] as string, close: h["close"] as string, closed: !!h["closed"] } : { day, open: "", close: "", closed: true };
  });
}

/** Local weekday name and minutes-since-midnight for an instant in a timezone. */
export function localParts(iso: string | Date, tz: string) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: get("weekday"), minutes: Number(get("hour")) * 60 + Number(get("minute")), date: `${get("year")}-${get("month")}-${get("day")}` };
}

const toMin = (hhmm: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

export type HoursResult = { open: boolean; day: string | null; hours: DayHours | null; timezone: string; reason: string };

export function checkBusinessHoursCore(rawHours: unknown, tz: string, when: string | Date): HoursResult {
  const lp = localParts(when, tz);
  if (!lp) return { open: false, day: null, hours: null, timezone: tz, reason: "Invalid date/time" };
  const h = normalizeHours(rawHours).find((x) => x.day === lp.day)!;
  if (h.closed) return { open: false, day: lp.day, hours: h, timezone: tz, reason: `Business is closed on ${lp.day}` };
  const o = toMin(h.open), c = toMin(h.close);
  if (Number.isNaN(o) || Number.isNaN(c) || o >= c) return { open: false, day: lp.day, hours: h, timezone: tz, reason: `Stored hours for ${lp.day} are invalid; treated as closed` };
  // Opening time inclusive, closing time exclusive.
  return lp.minutes >= o && lp.minutes < c
    ? { open: true, day: lp.day, hours: h, timezone: tz, reason: `Open ${h.open}–${h.close} on ${lp.day}` }
    : { open: false, day: lp.day, hours: h, timezone: tz, reason: `Outside business hours (${h.open}–${h.close} on ${lp.day})` };
}

/** True when the whole [start,end) window falls inside one day's open hours. */
export function windowWithinHours(rawHours: unknown, tz: string, startIso: string, endIso: string) {
  const s = localParts(startIso, tz), e = localParts(endIso, tz);
  if (!s || !e || s.date !== e.date) return false;
  const h = normalizeHours(rawHours).find((x) => x.day === s.day)!;
  if (h.closed) return false;
  const o = toMin(h.open), c = toMin(h.close);
  return s.minutes >= o && e.minutes <= c && e.minutes > s.minutes;
}

// ---------- Services & price ----------
export const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export type ServiceResult =
  | { found: true; service: { id: string; name: string; description: string | null; durationMinutes: number | null; priceLabel: string; basePrice: number | null; priceMax: number | null; requiresQuote: boolean }; reason: string }
  | { found: false; code: "not_found" | "inactive" | "invalid_input"; reason: string };

export function getServiceCore(services: ServiceRow[], nameInput: unknown): ServiceResult {
  if (typeof nameInput !== "string" || !normName(nameInput)) return { found: false, code: "invalid_input", reason: "Service name is blank" };
  const key = normName(nameInput);
  const match = services.find((s) => normName(s.name) === key);
  if (!match) return { found: false, code: "not_found", reason: "No service with this name is offered by the business" };
  if (!match.is_active) return { found: false, code: "inactive", reason: "This service is not currently offered" };
  return {
    found: true,
    reason: "Matched an active stored service",
    service: { id: match.id, name: match.name, description: match.description, durationMinutes: match.duration_minutes, priceLabel: match.price_label, basePrice: match.base_price, priceMax: match.price_max, requiresQuote: match.requires_quote },
  };
}

export type PriceResult =
  | { type: "fixed"; amount: number; label: string; serviceId: string; reason: string }
  | { type: "range"; min: number; max: number; label: string; serviceId: string; reason: string }
  | { type: "quote_required"; label: string; serviceId: string; startingFrom: number | null; guaranteed: false; reason: string }
  | { type: "unavailable"; reason: string };

/** Customer text is never an input to this function: stored data alone decides the price. */
export function getPriceCore(services: ServiceRow[], nameInput: unknown): PriceResult {
  const r = getServiceCore(services, nameInput);
  if (!r.found) return { type: "unavailable", reason: `No price given: ${r.reason}` };
  const s = r.service;
  // A stored base price on a quote-required service is only a starting point, never a fixed price.
  if (s.requiresQuote) return { type: "quote_required", label: s.priceLabel, serviceId: s.id, startingFrom: s.basePrice, guaranteed: false, reason: s.basePrice != null ? `Service requires a custom quote; configured starting price $${s.basePrice} is not a guaranteed price` : "Service requires a custom quote" };
  if (s.basePrice != null && s.priceMax != null && s.priceMax > s.basePrice)
    return { type: "range", min: s.basePrice, max: s.priceMax, label: s.priceLabel, serviceId: s.id, reason: "Approved stored price range" };
  if (s.basePrice != null) return { type: "fixed", amount: s.basePrice, label: s.priceLabel, serviceId: s.id, reason: "Approved stored price" };
  return { type: "quote_required", label: s.priceLabel, serviceId: s.id, startingFrom: null, guaranteed: false, reason: "No approved price stored; quote required" };
}

// ---------- Emergencies & escalation ----------
const normText = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

export type ConditionType = "none" | "indoor_temp_above" | "indoor_temp_below" | "outdoor_temp_above" | "outdoor_temp_below";
export type RuleMatch = { ruleId: string; description: string; priority: number; action: string; matched: string[] };
export type RuleCheck = RuleMatch & { status: "met" | "condition_unconfirmed" | "condition_not_met" | "context_missing"; detail: string; needsInfo: string | null };

/**
 * Temperatures the customer explicitly stated in °F, tagged indoor/outdoor only when
 * the same sentence names the location. Unlabeled or Celsius figures are ignored — never assumed.
 */
export function extractStatedTemps(message: string) {
  const out: { location: "indoor" | "outdoor"; value: number }[] = [];
  for (const sentence of message.toLowerCase().split(/(?:(?<!\d)\.|\.(?!\d)|[;!?\n])+/)) {
    const re = /(-?\d{1,3}(?:\.\d+)?)\s*(?:°\s*f\b|°(?!\s*c)|degrees?(?:\s*f(?:ahrenheit)?\b)?(?!\s*(?:c\b|celsius))|f\b)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(sentence))) {
      const near = (words: RegExp) => { let best = Infinity; let w: RegExpExecArray | null; const r = new RegExp(words.source, "g"); while ((w = r.exec(sentence))) best = Math.min(best, Math.abs(w.index - m!.index)); return best; };
      const din = near(/\b(inside|indoors?|in the (?:house|home|room|apartment)|in here|thermostat|upstairs|downstairs)\b/);
      const dout = near(/\b(outside|outdoors?|out there|outdoor temp\w*)\b/);
      if (din === Infinity && dout === Infinity) continue;
      out.push({ location: din <= dout ? "indoor" : "outdoor", value: Number(m[1]) });
    }
  }
  return out;
}

function checkCondition(type: string, threshold: number | null | undefined, message: string): Pick<RuleCheck, "status" | "detail" | "needsInfo"> {
  if (!type || type === "none") return { status: "met", detail: "Trigger keyword is sufficient for this rule", needsInfo: null };
  const [loc, , dir] = type.split("_") as ["indoor" | "outdoor", string, "above" | "below"];
  const label = `${loc} temperature ${dir} ${threshold}°F`;
  const temps = extractStatedTemps(message).filter((t) => t.location === loc);
  if (threshold == null || !temps.length) return { status: "condition_unconfirmed", detail: `Condition (${label}) cannot be confirmed: no ${loc} temperature stated`, needsInfo: `${loc} temperature` };
  const hit = temps.find((t) => (dir === "above" ? t.value > threshold : t.value < threshold));
  return hit
    ? { status: "met", detail: `Stated ${loc} temperature ${hit.value}°F meets condition (${label})`, needsInfo: null }
    : { status: "condition_not_met", detail: `Stated ${loc} temperature ${temps[0]!.value}°F does not meet condition (${label})`, needsInfo: null };
}

// Deterministic negation: a trigger phrase is ignored only when a negation cue directly governs it
// (cue within the 2 words before it, in the same clause, not hedged like "not sure"). Any other,
// un-negated occurrence anywhere in the conversation still matches, so genuine emergencies win.
const NEG_CUE = new Set(["no", "not", "never", "without", "nothing", "nor", "neither", "dont", "doesnt", "isnt", "arent", "wasnt", "werent", "didnt", "havent", "hasnt", "cant", "cannot", "wont", "aint"]);
const HEDGE = new Set(["sure", "know", "certain", "think", "if", "whether", "maybe", "positive"]);
const AFTER_NEGATED = new Set(["problem", "problems", "issue", "issues", "trouble", "concern", "concerns"]);
function clauses(message: string): string[] {
  return message.toLowerCase().replace(/[’‘`]/g, "'").replace(/(\w)'(t|s|re|ve|ll|d|m)\b/g, "$1$2")
    .split(/[.,;:!?\n()]+|\b(?:but|however|although|though|and|except)\b/).map((c) => normText(c)).filter((c) => c.trim());
}
export function phraseUnnegated(message: string, phrase: string): boolean {
  const kw = normText(phrase.replace(/'/g, ""));
  if (!kw.trim()) return false;
  for (const c of clauses(message)) {
    let from = 0, idx: number;
    while ((idx = c.indexOf(kw, from)) >= 0) {
      from = idx + 1;
      const before = c.slice(0, idx).trim().split(" ").filter(Boolean).slice(-3);
      const after = c.slice(idx + kw.length).trim().split(" ")[0] ?? "";
      const cue = before.slice(-2).some((w) => NEG_CUE.has(w)) || (before.length === 3 && NEG_CUE.has(before[0]!) && !HEDGE.has(before[1]!));
      const hedged = before.some((w) => HEDGE.has(w));
      const selfNegatedNoun = kw.trim().startsWith("no ") && AFTER_NEGATED.has(after);
      if ((!cue || hedged) && !selfNegatedNoun) return true;
    }
  }
  return false;
}

/** All active rules whose trigger keywords appear (un-negated), with their condition/context outcome. */
export function checkRules(rules: RuleRow[], ruleType: string, message: unknown): RuleCheck[] {
  if (typeof message !== "string" || !message.trim()) return [];
  const has = (kws: string[]) => kws.filter((k) => k.trim() && phraseUnnegated(message, k)).map((k) => normText(k).trim());
  return rules
    .filter((r) => r.is_active && r.rule_type === ruleType)
    .map((r) => ({ r, matched: has(r.keywords) }))
    .filter((x) => x.matched.length > 0)
    .sort((a, b) => a.r.priority - b.r.priority)
    .map(({ r, matched }) => {
      const base = { ruleId: r.id, description: r.description, priority: r.priority, action: r.action, matched };
      const ctx = r.context_keywords ?? [];
      if (ctx.length && !has(ctx).length) return { ...base, status: "context_missing" as const, detail: "Trigger mentioned, but none of the rule's required context phrases (HVAC failure / safety concern) were stated", needsInfo: null };
      return { ...base, ...checkCondition(r.condition_type ?? "none", r.condition_value == null ? null : Number(r.condition_value), message) };
    });
}

/** Rules whose triggers matched AND whose required condition/context is satisfied. */
export function matchRules(rules: RuleRow[], ruleType: string, message: unknown): RuleMatch[] {
  return checkRules(rules, ruleType, message).filter((c) => c.status === "met").map(({ ruleId, description, priority, action, matched }) => ({ ruleId, description, priority, action, matched }));
}

export type EmergencyResult =
  | { emergency: true; rule: RuleMatch; allMatches: RuleMatch[]; unconfirmed: RuleCheck[]; action: string; reason: string }
  | { emergency: false; allMatches: []; unconfirmed: RuleCheck[]; needsInfo: string[]; reason: string };

export function evaluateEmergencyCore(rules: RuleRow[], message: unknown): EmergencyResult {
  const checks = checkRules(rules, "emergency", message);
  const met = matchRules(rules, "emergency", message);
  const unconfirmed = checks.filter((c) => c.status === "condition_unconfirmed");
  const top = met[0];
  if (top) return { emergency: true, rule: top, allMatches: met, unconfirmed, action: top.action, reason: `Matched emergency rule: ${top.description}` };
  const needsInfo = [...new Set(unconfirmed.map((c) => c.needsInfo!).filter(Boolean))];
  const reason = unconfirmed.length
    ? `Emergency not confirmed: ${unconfirmed.map((c) => `${c.description} — ${c.detail}`).join("; ")}`
    : checks.length ? `No emergency: ${checks.map((c) => `${c.description} — ${c.detail}`).join("; ")}` : "No active emergency rule matched the message";
  return { emergency: false, allMatches: [], unconfirmed, needsInfo, reason };
}

export type EscalationResult =
  | { escalate: true; reason: string; ruleId: string; priority: "urgent" | "high"; source: "emergency" | "escalation" }
  | { escalate: false; reason: string; ruleId: null; priority: "normal"; needsInfo: string[] };

/** Escalate only on an active configured rule whose conditions are met; never on an invented reason. */
export function evaluateEscalationCore(rules: RuleRow[], message: unknown): EscalationResult {
  const e = evaluateEmergencyCore(rules, message);
  if (e.emergency) return { escalate: true, reason: e.reason, ruleId: e.rule.ruleId, priority: e.rule.priority <= 2 ? "urgent" : "high", source: "emergency" };
  const x = matchRules(rules, "escalation", message)[0];
  if (x) return { escalate: true, reason: `Matched escalation rule: ${x.description}`, ruleId: x.ruleId, priority: "high", source: "escalation" };
  return { escalate: false, reason: e.unconfirmed.length ? e.reason : "No configured emergency or escalation rule matched", ruleId: null, priority: "normal", needsInfo: e.needsInfo };
}

// ---------- Availability ----------
export type SlotOut = { id: string; startsAt: string; endsAt: string };

export function getAvailableSlotsCore(opts: { slots: SlotRow[]; appts: ApptRow[]; hours: unknown; tz: string; businessId: string; date: string; now?: Date | undefined }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) return { ok: false as const, slots: [] as SlotOut[], reason: "Requested date must be YYYY-MM-DD" };
  const now = opts.now ?? new Date();
  const active = opts.appts.filter((a) => a.status !== "Cancelled");
  const slots = opts.slots
    .filter((s) => s.business_id === opts.businessId && !s.is_booked)
    .filter((s) => localParts(s.starts_at, opts.tz)?.date === opts.date)
    .filter((s) => new Date(s.starts_at) > now)
    .filter((s) => windowWithinHours(opts.hours, opts.tz, s.starts_at, s.ends_at))
    .filter((s) => !active.some((a) => a.slot_id === s.id || (new Date(a.starts_at) < new Date(s.ends_at) && new Date(a.ends_at) > new Date(s.starts_at))))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map((s) => ({ id: s.id, startsAt: s.starts_at, endsAt: s.ends_at }));
  return { ok: true as const, slots, reason: slots.length ? `${slots.length} stored slot(s) available` : "No stored slots are available on this date" };
}

/** Pre-booking validation run before the atomic database booking. */
export function validateBookingCore(opts: { slot: SlotRow | null; businessId: string; leadExists: boolean; hours: unknown; tz: string; appts: ApptRow[]; now?: Date }) {
  const { slot } = opts;
  if (!slot) return { ok: false as const, code: "slot_not_found", reason: "Slot does not exist" };
  if (slot.business_id !== opts.businessId) return { ok: false as const, code: "wrong_business", reason: "Slot belongs to a different business" };
  if (!opts.leadExists) return { ok: false as const, code: "lead_not_found", reason: "Lead does not exist for this business" };
  if (slot.is_booked) return { ok: false as const, code: "slot_unavailable", reason: "Slot is already booked" };
  if (new Date(slot.starts_at) <= (opts.now ?? new Date())) return { ok: false as const, code: "slot_in_past", reason: "Slot has already started" };
  if (!windowWithinHours(opts.hours, opts.tz, slot.starts_at, slot.ends_at)) return { ok: false as const, code: "outside_hours", reason: "Slot is outside business hours" };
  if (opts.appts.some((a) => a.status !== "Cancelled" && new Date(a.starts_at) < new Date(slot.ends_at) && new Date(a.ends_at) > new Date(slot.starts_at)))
    return { ok: false as const, code: "slot_conflict", reason: "An existing appointment overlaps this slot" };
  return { ok: true as const, code: "valid", reason: "Slot can be booked" };
}
