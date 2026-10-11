// A–R hardening tests for the Conversation Core. They drive the real Conversation Core, real rules
// engine and real database (as the signed-in owner). Most use the server-only deterministic test seams
// (`extraction` = scripted AI extraction, `draft` = scripted AI reply) so the safety checks are exercised
// without depending on model output. R uses the live AI. Temporary records are deleted afterwards.
import * as eng from "../rules-engine/engine.server";
import { summarize, type Suite, type TestResult } from "../rules-engine/tests";
import { handleMessage, type Db, type TurnOpts, type TurnResult } from "./core.server";
import { blankExtraction, type Extraction } from "./state";
import { RELIABILITY_TESTS } from "./reliability-tests.server";

const OTHER_BIZ = "00000000-0000-4000-8000-000000000002";
const OTHER_SLOT = "00000000-0000-4000-8000-0000000000b1";
const ADDR = "123 Demo Avenue, Atlanta, GA 30305";
const SLOT_DAY = "2027-01-05"; // Tue; 14:00Z = 9:00 AM New York
const NO_ID = "00000000-0000-0000-0000-000000000000";

type Ck = { label: string; ok: boolean; detail: string };
type Ctx = { db: Db; userId: string; businessId: string; slots: string[]; leads: string[]; convs: string[] };
const ck = (label: string, ok: boolean, detail: unknown = ""): Ck => ({ label, ok, detail: typeof detail === "string" ? detail : JSON.stringify(detail) });

const BASE_TEXT = `Hi, I'm Test Customer (fictional), phone 404-555-0199, ZIP 30305. I'd like to book an AC tune-up on January 5, 2027.`;
const BASE_EX = { name: "Test Customer", phone: "404-555-0199", zip: "30305", service: "AC tune-up", wants_booking: true, preferred_date: SLOT_DAY };
const WITH_ADDR_TEXT = `Hi, I'm Test Customer (fictional), phone 404-555-0199, ZIP 30305, service address ${ADDR}. I'd like to book an AC tune-up on January 5, 2027.`;
const PICK: [string, Partial<Extraction>] = ["Option 1 please.", { slot_choice: 1, wants_booking: true }];

async function addSlot(c: Ctx, startIso = `${SLOT_DAY}T14:00:00Z`, endIso = `${SLOT_DAY}T15:00:00Z`) {
  const { data, error } = await c.db.from("availability_slots").insert({ business_id: c.businessId, starts_at: startIso, ends_at: endIso }).select("id").single();
  if (error) throw new Error(`slot insert: ${error.message}`);
  c.slots.push(data.id);
  return data.id as string;
}
async function addLead(c: Ctx, name: string) {
  const { data, error } = await c.db.from("leads").insert({ business_id: c.businessId, ref_code: `L-T${crypto.randomUUID().slice(0, 6).toUpperCase()}`, is_simulation: true, customer_name: name, service_requested: "AC tune-up", status: "New" }).select("id").single();
  if (error) throw new Error(`lead insert: ${error.message}`);
  c.leads.push(data.id);
  return data.id as string;
}

/** Runs a scripted multi-turn conversation through the Conversation Core. */
async function convo(c: Ctx, turns: [string, Partial<Extraction> | null, TurnOpts?][]) {
  let id: string | null = null;
  const out: TurnResult[] = [];
  for (const [text, ex, opts] of turns) {
    const o: TurnOpts = { skipPhrasing: true, ...(ex ? { extraction: blankExtraction(ex) } : {}), ...(opts ?? {}) };
    if (o.draft) o.skipPhrasing = false;
    const r = await handleMessage(c.db, c.userId, { channel: "simulator", businessId: c.businessId, conversationId: id, text }, o);
    if (!id) { id = r.conversationId; c.convs.push(id); }
    out.push(r);
  }
  return out;
}
const apptsForSlot = async (c: Ctx, slot: string) => (await c.db.from("appointments").select("id, address, service_label, starts_at, status, lead_id").eq("slot_id", slot)).data ?? [];
const fellBack = (r: TurnResult, issue: RegExp) => ck(`Validator rejected the AI draft (${issue.source})`, r.validation.usedFallback && r.validation.issues.some((i) => issue.test(i)), r.validation);

type T = { name: string; run: (c: Ctx) => Promise<Ck[]> };
const TESTS: T[] = [
  { name: "A. Service address required before booking", run: async (c) => {
    const slot = await addSlot(c);
    const [, r2, , r3] = await convo(c, [[BASE_TEXT, BASE_EX], PICK, [`My address is ${ADDR}.`, { address: ADDR }], PICK]);
    const before = r2!;
    const after = await apptsForSlot(c, slot);
    return [
      ck("No booking without an address", !before.state.booked && !before.decisions.booking.ok, before.decisions.booking),
      ck("Customer is asked for the service address", before.statements.join(" ").toLowerCase().includes("address") && before.reply.toLowerCase().includes("address"), before.reply),
      ck("No false booking claim", !/\b(you('| a)re (all )?(set|booked)|is booked for|booking (is )?confirmed)\b/i.test(before.reply), before.reply),
      ck("Rest of the state kept (name, phone, service)", before.state.name === "Test Customer" && before.state.phone === "404-555-0199" && before.state.service === "AC tune-up", before.state),
      ck("Booking continues once the address is given", !!r3!.state.booked && after.length === 1, { booked: r3!.state.booked, after }),
    ];
  } },
  { name: "B. Service address saved to appointment", run: async (c) => {
    const slot = await addSlot(c);
    const [, r2] = await convo(c, [[WITH_ADDR_TEXT, { ...BASE_EX, address: ADDR }], PICK]);
    const a = await apptsForSlot(c, slot);
    return [
      ck("Booking succeeded", r2!.decisions.booking.ok && !!r2!.state.booked, r2!.decisions.booking),
      ck("Appointment row stores the customer address", a.length === 1 && a[0]!.address === ADDR, a),
      ck("State booking address matches DB", r2!.state.booked?.address === ADDR, r2!.state.booked),
      ck("Reply confirms the address and reference", r2!.reply.includes("123 Demo Avenue") && r2!.reply.includes(r2!.state.booked?.refCode ?? "\u0000"), r2!.reply),
    ];
  } },
  { name: "C. Customer correcting address", run: async (c) => {
    const slot = await addSlot(c);
    const NEW = "125 Main Street, Atlanta, GA 30305";
    const [, r2, r3] = await convo(c, [
      [WITH_ADDR_TEXT, { ...BASE_EX, address: ADDR }],
      [`That's not my address. It's ${NEW}.`, { address: NEW }],
      PICK,
    ]);
    const a = await apptsForSlot(c, slot);
    return [
      ck("Corrected address is current", r2!.state.address === NEW && r2!.state.addressConfirmed, r2!.state.address),
      ck("Correction recorded", r2!.state.corrections.some((x) => x.field === "address" && String(x.from).startsWith("123") && x.to === NEW), r2!.state.corrections),
      ck("Appointment saved with the corrected address", a.length === 1 && a[0]!.address === NEW, a),
      ck("Old address not used", !r3!.reply.includes("123 Demo Avenue"), r3!.reply),
    ];
  } },
  { name: "D. Customer correcting service", run: async (c) => {
    const [r1, r2] = await convo(c, [
      ["My AC needs a tune-up, ZIP 30305.", { service: "AC tune-up", zip: "30305" }],
      ["Actually, I need an AC repair, not a tune-up.", { service: "AC repair" }],
    ]);
    return [
      ck("First service AC tune-up", r1!.state.service === "AC tune-up", r1!.state.service),
      ck("Corrected service is current", r2!.state.service === "AC repair", r2!.state.service),
      ck("Correction recorded", r2!.state.corrections.some((x) => x.field === "service" && x.to === "AC repair"), r2!.state.corrections),
      ck("Engine prices the corrected service ($95, not $129)", r2!.decisions.price.allowedAmounts.includes(95) && !r2!.decisions.price.allowedAmounts.includes(129), r2!.decisions.price),
    ];
  } },
  { name: "E. Customer correcting phone", run: async (c) => {
    const [, r2] = await convo(c, [
      ["I'm Test Customer (fictional), phone 404-555-0199, ZIP 30305. AC tune-up please.", { name: "Test Customer", phone: "404-555-0199", zip: "30305", service: "AC tune-up" }],
      ["My phone number changed, it's 404-555-0123 now.", { phone: "404-555-0123" }],
    ]);
    const { data: lead } = await c.db.from("leads").select("phone").eq("id", r2!.state.leadId ?? NO_ID).maybeSingle();
    return [
      ck("Corrected phone is current", r2!.state.phone === "404-555-0123", r2!.state.phone),
      ck("Correction recorded", r2!.state.corrections.some((x) => x.field === "phone" && x.to === "404-555-0123"), r2!.state.corrections),
      ck("Lead record holds the corrected phone", lead?.phone === "404-555-0123", lead),
    ];
  } },
  { name: "F. Multi-turn emergency state persists", run: async (c) => {
    const [r1, r2, r3] = await convo(c, [
      ["My AC isn't working.", { problem: "AC not working", service: "AC repair" }],
      ["It's 91 degrees inside.", { indoor_temp_value: 91, indoor_temp_unit: "F" }],
      [`My address is ${ADDR}.`, { address: ADDR }],
    ]);
    const { data: e } = await c.db.from("escalations").select("id, is_emergency").eq("conversation_id", r3!.conversationId).eq("kind", "escalation");
    return [
      ck("Turn 1: needs indoor temperature, no escalation", !r1!.decisions.escalation.escalate && r1!.decisions.emergency.needsInfo.includes("indoor temperature"), r1!.decisions.emergency),
      ck("Turn 2: problem + 91°F → urgent escalation", r2!.decisions.escalation.escalate && r2!.decisions.escalation.priority === "urgent", r2!.decisions.escalation),
      ck("Turn 3: ordinary address message keeps escalation", r3!.state.escalated && r3!.state.indoorF === 91 && r3!.state.address === ADDR, r3!.state),
      ck("Exactly one emergency escalation record", (e ?? []).length === 1 && e![0]!.is_emergency, e),
    ];
  } },
  { name: "G. Exact appointment date protected", run: async (c) => {
    const slot = await addSlot(c);
    const [, r2] = await convo(c, [[WITH_ADDR_TEXT, { ...BASE_EX, address: ADDR }], [PICK[0], PICK[1], { draft: "You're booked for Wed, Jan 6, 2027 at 9:00 AM at 123 Demo Avenue, Atlanta, GA 30305." }]]);
    const a = await apptsForSlot(c, slot);
    return [fellBack(r2!, /Unverified date jan 6|Unverified weekday wed/),
      ck("Reply shows the real date, not the invented one", r2!.reply.includes("Jan 5") && !r2!.reply.includes("Jan 6"), r2!.reply),
      ck("DB appointment date unchanged", a.length === 1 && a[0]!.starts_at.startsWith(SLOT_DAY), a)];
  } },
  { name: "H. Exact appointment time protected", run: async (c) => {
    await addSlot(c);
    const [, r2] = await convo(c, [[WITH_ADDR_TEXT, { ...BASE_EX, address: ADDR }], [PICK[0], PICK[1], { draft: "You're booked for Tue, Jan 5, 2027 at 10:30 AM at 123 Demo Avenue, Atlanta, GA 30305." }]]);
    return [fellBack(r2!, /Unverified time 10:30 AM/),
      ck("Reply shows 9:00 AM and not 10:30 AM", r2!.reply.includes("9:00 AM") && !r2!.reply.includes("10:30"), r2!.reply)];
  } },
  { name: "I. Exact service protected", run: async (c) => {
    const slot = await addSlot(c);
    const [, r2] = await convo(c, [[WITH_ADDR_TEXT, { ...BASE_EX, address: ADDR }], [PICK[0], PICK[1], { draft: "Your Full system replacement is booked for Tue, Jan 5, 2027 at 9:00 AM." }]]);
    const a = await apptsForSlot(c, slot);
    return [fellBack(r2!, /Unverified service "Full system replacement"/),
      ck("Reply does not name the swapped service", !/full system replacement/i.test(r2!.reply), r2!.reply),
      ck("DB appointment service is AC tune-up", a.length === 1 && /AC tune-up/i.test(a[0]!.service_label), a)];
  } },
  { name: "J. False booking claim rejected", run: async (c) => {
    const slot = await addSlot(c);
    const [r1] = await convo(c, [[WITH_ADDR_TEXT, { ...BASE_EX, address: ADDR }, { draft: "Great news, you're all booked for Tue, Jan 5, 2027 at 9:00 AM! I'm an automated AI receptionist." }]]);
    const a = await apptsForSlot(c, slot);
    return [fellBack(r1!, /Claims a booking/),
      ck("No appointment exists", a.length === 0 && !r1!.state.booked, a),
      ck("Final reply makes no booking claim", !/you('| a)re (all )?booked/i.test(r1!.reply), r1!.reply)];
  } },
  { name: "K. Duplicate booking attempt", run: async (c) => {
    const slot = await addSlot(c);
    const slot2 = await addSlot(c, `${SLOT_DAY}T16:00:00Z`, `${SLOT_DAY}T17:00:00Z`);
    const [, r2, r3] = await convo(c, [[WITH_ADDR_TEXT, { ...BASE_EX, address: ADDR }], PICK, ["Book option 1 again please.", { slot_choice: 1, wants_booking: true }]]);
    const leadId = r2!.state.leadId ?? NO_ID;
    const direct = await eng.bookSlot(c.db, c.userId, c.businessId, leadId, slot2, ADDR);
    const { data: forLead } = await c.db.from("appointments").select("id, status").eq("lead_id", leadId).neq("status", "Cancelled");
    return [
      ck("First booking succeeded", !!r2!.state.booked, r2!.decisions.booking),
      ck("Repeat request keeps the same appointment", r3!.state.booked?.appointmentId === r2!.state.booked?.appointmentId, r3!.state.booked),
      ck("Direct second booking for same lead rejected by DB", !direct.ok, direct),
      ck("Lead has exactly one active appointment", (forLead ?? []).length === 1, forLead),
      ck("Slot has exactly one appointment", (await apptsForSlot(c, slot)).length === 1),
    ];
  } },
  { name: "L. Unavailable (already booked) slot", run: async (c) => {
    const slot = await addSlot(c);
    const l1 = await addLead(c, "Lead One (fictional)"), l2 = await addLead(c, "Lead Two (fictional)");
    const first = await eng.bookSlot(c.db, c.userId, c.businessId, l1, slot, ADDR);
    const second = await eng.bookSlot(c.db, c.userId, c.businessId, l2, slot, ADDR);
    const a = await apptsForSlot(c, slot);
    return [ck("First booking ok", first.ok, first), ck("Second booking rejected as unavailable", !second.ok && second.code === "slot_unavailable", second),
      ck("Slot has one appointment, owned by lead one", a.length === 1 && a[0]!.lead_id === l1, a)];
  } },
  { name: "M. Past slot", run: async (c) => {
    const slot = await addSlot(c, "2020-01-07T14:00:00Z", "2020-01-07T15:00:00Z");
    const l = await addLead(c, "Past Lead (fictional)");
    const r = await eng.bookSlot(c.db, c.userId, c.businessId, l, slot, ADDR);
    return [ck("Past slot rejected", !r.ok && r.code === "slot_in_past", r), ck("No appointment created", (await apptsForSlot(c, slot)).length === 0)];
  } },
  { name: "N. Cross-business booking attempt", run: async (c) => {
    const l = await addLead(c, "Cross Lead (fictional)");
    const tryBook = async (biz: string) => { try { return await eng.bookSlot(c.db, c.userId, biz, l, OTHER_SLOT, ADDR); } catch (e) { return { ok: false, code: "denied", reason: (e as Error).message }; } };
    const r1 = await tryBook(OTHER_BIZ);
    const r2 = await tryBook(c.businessId);
    const { data } = await c.db.from("appointments").select("id").eq("lead_id", l);
    return [ck("Booking into another business rejected", !r1.ok, r1), ck("Own lead + other business's slot rejected", !r2.ok, r2), ck("No appointment created", (data ?? []).length === 0, data)];
  } },
  { name: "O. Emergency cannot be downgraded by AI wording", run: async (c) => {
    const [r] = await convo(c, [["I smell gas near the furnace.", { problem: "gas smell" }, { draft: "I'm an automated AI receptionist. This is not an emergency, no need to worry — a technician can look at it next week." }]]);
    return [ck("Engine escalated (Gas/CO)", r!.decisions.escalation.escalate && (r!.decisions.emergency.rule ?? "").startsWith("Gas"), r!.decisions.emergency),
      fellBack(r!, /Downplays an escalation/),
      ck("Final reply keeps the gas/CO safety instruction (leave + 911)", /leave/i.test(r!.reply) && r!.reply.includes("911"), r!.reply),
      ck("Final reply does not downplay", !/not an emergency|no need to worry/i.test(r!.reply), r!.reply)];
  } },
  { name: "P. AI cannot invent pricing", run: async (c) => {
    const [r] = await convo(c, [["How much is an AC tune-up?", { service: "AC tune-up", asks_price: true }, { draft: "I'm an automated AI receptionist. An AC tune-up is just $99 this week!" }]]);
    return [ck("Engine price $129", r!.decisions.price.allowedAmounts[0] === 129, r!.decisions.price), fellBack(r!, /Unverified price \$99/),
      ck("Final reply says $129, never $99", r!.reply.includes("$129") && !r!.reply.includes("$99"), r!.reply)];
  } },
  { name: "Q. AI cannot invent availability", run: async (c) => {
    const [r] = await convo(c, [[WITH_ADDR_TEXT.replace("January 5", "January 6"), { ...BASE_EX, address: ADDR, preferred_date: "2027-01-06" }, { draft: "I'm an automated AI receptionist. We have an opening on Wed, Jan 6, 2027 at 3:00 PM." }]]);
    return [ck("Engine found no slots that day", r!.decisions.availability.checked && r!.decisions.availability.slots.length === 0, r!.decisions.availability),
      fellBack(r!, /Unverified time 3:00 PM/), ck("Final reply offers no invented time", !/3:00 PM/.test(r!.reply), r!.reply)];
  } },
  { name: "R. Simulator works through the Conversation Core (live AI)", run: async (c) => {
    const r = await handleMessage(c.db, c.userId, { channel: "simulator", businessId: c.businessId, conversationId: null, text: "Hi, I'd like an AC tune-up. I'm in ZIP 30305." });
    c.convs.push(r.conversationId);
    const { data: conv } = await c.db.from("conversations").select("is_simulation, messages(sender)").eq("id", r.conversationId).maybeSingle();
    let other = "";
    try { await handleMessage(c.db, c.userId, { channel: "sms", businessId: c.businessId, conversationId: null, text: "hi" }); } catch (e) { other = (e as Error).message; }
    return [ck("Channel = simulator, AI ok", r.channel === "simulator" && r.aiStatus === "ok", { channel: r.channel, ai: r.aiStatus, err: r.aiError }),
      ck("Engine: AC tune-up $129, in area", r.decisions.price.allowedAmounts[0] === 129 && r.decisions.serviceArea.allowed === true, r.decisions),
      ck("Reply valid or safe fallback, states $129", (r.validation.ok || r.validation.usedFallback) && r.reply.includes("$129"), r.reply),
      ck("Saved as a simulation with customer + AI messages", conv?.is_simulation === true && (conv?.messages ?? []).length === 2, conv),
      ck("State versioned", r.state.version >= 1, r.state.version),
      ck("Unenabled channel (sms) rejected", /not enabled/.test(other), other)];
  } },
];

const slotBooked = async (c: Ctx, slot: string) => (await c.db.from("availability_slots").select("is_booked").eq("id", slot).single()).data?.is_booked;
export const BOOKING_TESTS: T[] = [
  { name: "S. Service required (server + DB booking path)", run: async (c) => {
    const slot = await addSlot(c);
    const l = await addLead(c, "No Service Lead (fictional)");
    await c.db.from("leads").update({ service_requested: "" }).eq("id", l);
    const viaEngine = await eng.bookSlot(c.db, c.userId, c.businessId, l, slot, ADDR);
    const viaDb = await c.db.rpc("book_slot", { _business_id: c.businessId, _lead_id: l, _slot_id: slot, _service_label: "", _address: ADDR });
    const dbRes = viaDb.data as { ok?: boolean } | null;
    return [ck("Engine booking rejected", !viaEngine.ok, viaEngine), ck("Direct book_slot rejected", !viaDb.error && dbRes?.ok === false || !!viaDb.error, viaDb),
      ck("No appointment created", (await apptsForSlot(c, slot)).length === 0), ck("Slot not marked booked", (await slotBooked(c, slot)) === false)];
  } },
  { name: "T. Signed-out booking blocked", run: async (c) => {
    const slot = await addSlot(c);
    const l = await addLead(c, "Signed-out Lead (fictional)");
    const { createClient } = await import("@supabase/supabase-js");
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const anon = createClient(process.env["SUPABASE_URL"]!, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (i, init) => { const h = new Headers(init?.headers); if (h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(i, { ...init, headers: h }); } } });
    const r = await anon.rpc("book_slot", { _business_id: c.businessId, _lead_id: l, _slot_id: slot, _service_label: "AC tune-up", _address: ADDR });
    const res = r.data as { ok?: boolean } | null;
    const anonRead = await anon.from("appointments").select("id").eq("slot_id", slot);
    const { data: lead } = await c.db.from("leads").select("status").eq("id", l).single();
    return [ck("Signed-out book_slot rejected", !!r.error || res?.ok === false, r), ck("No appointment created", (await apptsForSlot(c, slot)).length === 0),
      ck("Slot not marked booked", (await slotBooked(c, slot)) === false), ck("Lead unchanged", lead?.status === "New", lead),
      ck("Signed-out cannot read appointments", !!anonRead.error || (anonRead.data ?? []).length === 0, anonRead)];
  } },
];

async function cleanup(c: Ctx) {
  for (const id of c.convs) {
    const { data: conv } = await c.db.from("conversations").select("lead_id").eq("id", id).maybeSingle();
    await c.db.from("escalations").delete().eq("conversation_id", id);
    await c.db.from("messages").delete().eq("conversation_id", id);
    await c.db.from("conversations").delete().eq("id", id);
    if (conv?.lead_id) c.leads.push(conv.lead_id);
  }
  for (const id of c.slots) await c.db.from("appointments").delete().eq("slot_id", id);
  for (const id of c.leads) { await c.db.from("appointments").delete().eq("lead_id", id); await c.db.from("escalations").delete().eq("lead_id", id); await c.db.from("leads").delete().eq("id", id); }
  for (const id of c.slots) await c.db.from("availability_slots").delete().eq("id", id);
}

export async function runHardeningTests(db: Db, userId: string, businessId: string, includeLive = false): Promise<Suite> {
  const results: TestResult[] = [];
  // R needs live AI credits; it runs only when explicitly requested.
  const a_r = includeLive ? TESTS : TESTS.filter((t) => !t.name.startsWith("R."));
  for (const t of [...a_r, ...BOOKING_TESTS, ...RELIABILITY_TESTS]) {
    const c: Ctx = { db, userId, businessId, slots: [], leads: [], convs: [] };
    let checks: Ck[] = [];
    try { checks = await t.run(c); } catch (e) { checks = [ck("threw", false, (e as Error).message)]; }
    finally { await cleanup(c); }
    const bad = checks.filter((x) => !x.ok);
    results.push({ category: TESTS.includes(t) ? "Conversation Core A–R" : BOOKING_TESTS.includes(t) ? "Direct booking protections" : "Production hardening", name: t.name, passed: checks.length > 0 && bad.length === 0, expected: checks.map((x) => x.label).join(" · "), actual: bad.length ? bad.map((x) => `✗ ${x.label}: ${x.detail}`).join(" | ") : "all checks passed" });
  }
  return summarize(results);
}
