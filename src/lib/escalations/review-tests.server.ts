// Live tests for the staff escalation / follow-up review workflow, run as the signed-in member.
// They create simulation-only records (real AI + rules engine + database), exercise the workflow,
// then delete the temporary records. Audit entries stay (the activity log is insert-only).
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Db } from "@/lib/simulator/pipeline.server";
import { runTurn } from "@/lib/simulator/pipeline.server";
import { summarize, type TestResult } from "@/lib/rules-engine/tests";

const OTHER_BIZ = "00000000-0000-4000-8000-000000000002";
const show = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

export async function runReviewTests(db: Db, userId: string, businessId: string) {
  const out: TestResult[] = [];
  const t = async (category: string, name: string, expected: unknown, fn: () => Promise<unknown>) => {
    let actual: unknown;
    try { actual = await fn(); } catch (e) { actual = `threw: ${(e as Error).message}`; }
    out.push({ category, name, passed: show(actual) === show(expected), expected: show(expected), actual: show(actual) });
  };
  const convs: string[] = [];
  const escIds: string[] = [];
  const listIds = async () => ((await db.from("escalations").select("id").eq("business_id", businessId)).data ?? []).map((r) => r.id);
  const get = async (id: string) => (await db.from("escalations").select("*").eq("id", id).single()).data!;
  const setStatus = async (id: string, status: string, note?: string) => {
    const { error } = await db.from("escalations").update({ status, ...(note !== undefined ? { resolution_note: note } : {}) }).eq("id", id);
    return error ? "rejected" : "ok";
  };

  try {
    // 1. Normal (non-emergency) escalation appears
    const { data: normal, error: nErr } = await db.from("escalations").insert({
      business_id: businessId, ref_code: `E-TEST-${crypto.randomUUID().slice(0, 6)}`, customer_name: "Test Customer (fictional)",
      reason: "Matched escalation rule: test (non-emergency)", urgency: "High", kind: "escalation", is_emergency: false, is_simulation: true,
      decision: { escalation: { escalate: true, priority: "high" } }, collected: { zip: "30305" },
    }).select("id").single();
    if (nErr) throw new Error(nErr.message);
    escIds.push(normal.id);
    await t("Escalations", "normal escalation appears in the list", true, async () => (await listIds()).includes(normal.id));
    await t("Escalations", "normal escalation starts as New, not emergency", { status: "New", emergency: false }, async () => { const e = await get(normal.id); return { status: e.status, emergency: e.is_emergency }; });

    // 2. Emergency escalation from the real simulator pipeline
    const gasMsg = "I smell gas near my furnace. My ZIP is 30305.";
    const g = await runTurn(db, userId, businessId, null, gasMsg);
    convs.push(g.conversationId);
    const { data: gEsc } = await db.from("escalations").select("*").eq("conversation_id", g.conversationId).eq("kind", "escalation");
    const em = gEsc?.[0];
    if (em) escIds.push(em.id);
    await t("Escalations", "emergency escalation appears in the list", true, async () => !!em && (await listIds()).includes(em.id));
    await t("Escalations", "emergency flag, rule, original message and simulator source saved", { emergency: true, rule: true, message: gasMsg, sim: true, status: "New" },
      async () => ({ emergency: em?.is_emergency, rule: !!em?.rule_id, message: em?.trigger_message, sim: em?.is_simulation, status: em?.status }));
    await t("Escalations", "emergency decision snapshot matches the rules engine", true,
      async () => (em?.decision as { emergency?: { emergency?: boolean } })?.emergency?.emergency === true && g.decisions.emergency.emergency === true);

    // 3/4. AI failure and broken AI response create staff follow-ups
    const f1 = await runTurn(db, userId, businessId, null, "My AC is broken, ZIP 30305.", { forceAiFailure: "error" });
    convs.push(f1.conversationId);
    const f2 = await runTurn(db, userId, businessId, null, "How much is duct cleaning? ZIP 30305.", { forceAiFailure: "malformed" });
    convs.push(f2.conversationId);
    const fu = async (c: string) => (await db.from("escalations").select("*").eq("conversation_id", c).eq("kind", "staff_follow_up")).data?.[0];
    const fu1 = await fu(f1.conversationId), fu2 = await fu(f2.conversationId);
    if (fu1) escIds.push(fu1.id);
    if (fu2) escIds.push(fu2.id);
    await t("Follow-ups", "AI failure creates a staff follow-up", { kind: "staff_follow_up", status: "New" }, async () => ({ kind: fu1?.kind, status: fu1?.status }));
    await t("Follow-ups", "broken AI response creates a staff follow-up", { kind: "staff_follow_up", status: "New" }, async () => ({ kind: fu2?.kind, status: fu2?.status }));

    // 5. Escalation workflow New → In Review → Resolved, note required
    if (!em) throw new Error("No emergency escalation was created");
    const originalDecision = JSON.stringify(em.decision);
    await t("Escalations", "cannot skip review (New → Resolved)", "rejected", () => setStatus(em.id, "Resolved", "Called back the customer."));
    await t("Escalations", "escalation cannot use follow-up status In Progress", "rejected", () => setStatus(em.id, "In Progress"));
    await t("Escalations", "New → In Review", "ok", () => setStatus(em.id, "In Review"));
    await t("Escalations", "resolve without a note is rejected", "rejected", () => setStatus(em.id, "Resolved"));
    await t("Escalations", "resolve with a blank note is rejected", "rejected", () => setStatus(em.id, "Resolved", "   "));
    await t("Escalations", "In Review → Resolved with a note", "ok", () => setStatus(em.id, "Resolved", "Technician dispatched; customer advised to leave the home."));
    await t("Escalations", "resolved record keeps note, time and resolver", { status: "Resolved", note: true, at: true, by: userId },
      async () => { const e = await get(em.id); return { status: e.status, note: !!e.resolution_note, at: !!e.resolved_at, by: e.resolved_by }; });
    await t("Escalations", "resolved escalation still listed (history kept)", true, async () => (await listIds()).includes(em.id));
    await t("Escalations", "resolved escalation cannot be reopened", "rejected", () => setStatus(em.id, "New"));

    // 6. Original emergency decision is preserved
    await t("Emergency record", "cannot downgrade emergency flag", "rejected", async () => (await db.from("escalations").update({ is_emergency: false }).eq("id", em.id)).error ? "rejected" : "ok");
    await t("Emergency record", "cannot rewrite reason / urgency / decision / message", "rejected", async () =>
      (await db.from("escalations").update({ reason: "Not an emergency", urgency: "Low", decision: {}, trigger_message: "edited" }).eq("id", em.id)).error ? "rejected" : "ok");
    await t("Emergency record", "original rule, message, decision and timestamp unchanged after resolution", true, async () => {
      const e = await get(em.id);
      return e.is_emergency && e.rule_id === em.rule_id && e.trigger_message === gasMsg && JSON.stringify(e.decision) === originalDecision && e.raised_at === em.raised_at && e.urgency === em.urgency && e.reason === em.reason;
    });

    // 7. Follow-up workflow New → In Progress → Resolved
    if (!fu1) throw new Error("No staff follow-up was created");
    await t("Follow-ups", "follow-up cannot use escalation status In Review", "rejected", () => setStatus(fu1.id, "In Review"));
    await t("Follow-ups", "New → In Progress", "ok", () => setStatus(fu1.id, "In Progress"));
    await t("Follow-ups", "resolve without a note is rejected", "rejected", () => setStatus(fu1.id, "Resolved"));
    await t("Follow-ups", "In Progress → Resolved with a note", "ok", () => setStatus(fu1.id, "Resolved", "Called the customer back and booked manually."));
    await t("Follow-ups", "resolved follow-up keeps its resolution", { status: "Resolved", note: "Called the customer back and booked manually." },
      async () => { const e = await get(fu1.id); return { status: e.status, note: e.resolution_note }; });

    // 8. Conversation can be opened; messages are read-only
    await t("Conversation", "related conversation opens with customer and AI messages", { customer: true, ai: true }, async () => {
      const { data } = await db.from("conversations").select("id, messages(sender, body)").eq("id", em.conversation_id!).single();
      const m = data?.messages ?? [];
      return { customer: m.some((x) => x.sender === "customer" && x.body === gasMsg), ai: m.some((x) => x.sender === "ai") };
    });
    await t("Conversation", "historical messages cannot be edited", "rejected", async () => {
      const { data: msg } = await db.from("messages").select("id, body").eq("conversation_id", em.conversation_id!).eq("sender", "customer").limit(1).single();
      const { error } = await db.from("messages").update({ body: "edited by staff" }).eq("id", msg!.id);
      const { data: after } = await db.from("messages").select("body").eq("id", msg!.id).single();
      void error; return after?.body === msg!.body ? "rejected" : "edited"; // RLS denies with 0 rows or trigger errors; either way unchanged
    });
    await t("Conversation", "demo (non-simulation) messages cannot be deleted", "rejected", async () => {
      const { data: m } = await db.from("messages").select("id, conversations!inner(is_simulation)").eq("business_id", businessId).eq("conversations.is_simulation", false).limit(1).single();
      if (!m) return "no demo message";
      return (await db.from("messages").delete().eq("id", m.id)).error ? "rejected" : "deleted";
    });
    await t("History", "real (non-simulation) escalations cannot be deleted", "rejected", async () => {
      const { data: e } = await db.from("escalations").select("id").eq("business_id", businessId).eq("is_simulation", false).limit(1).single();
      if (!e) return "no demo escalation";
      return (await db.from("escalations").delete().eq("id", e.id)).error ? "rejected" : "deleted";
    });

    // 9. Audit entries
    const actions = async (id: string) => ((await db.from("audit_log").select("action").eq("entity_id", id)).data ?? []).map((a) => a.action).sort();
    await t("Audit", "escalation status changes, resolution and note audited", ["escalation_resolved", "escalation_status_changed", "escalation_status_changed", "resolution_note_added"], () => actions(em.id));
    await t("Audit", "follow-up status changes, resolution and note audited", ["followup_resolved", "followup_status_changed", "followup_status_changed", "resolution_note_added"], () => actions(fu1.id));

    // 10. Security
    await t("Security", "Business A cannot read Business B escalations", 0, async () => (await db.from("escalations").select("id").eq("business_id", OTHER_BIZ)).data?.length ?? -1);
    await t("Security", "Business A cannot change Business B escalations", 0, async () => (await db.from("escalations").update({ status: "In Review" }).eq("business_id", OTHER_BIZ).select("id")).data?.length ?? 0);
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const anon = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (i, init) => { const h = new Headers(init?.headers); if (h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(i, { ...init, headers: h }); } },
    });
    await t("Security", "signed-out user reads no escalations", 0, async () => (await anon.from("escalations").select("id")).data?.length ?? 0);
    await t("Security", "signed-out user cannot change escalations", 0, async () => (await anon.from("escalations").update({ status: "In Review" }).eq("business_id", businessId).select("id")).data?.length ?? 0);
  } catch (e) {
    out.push({ category: "Setup", name: "test run completed", passed: false, expected: "no error", actual: (e as Error).message });
  } finally {
    for (const id of escIds) await db.from("escalations").delete().eq("id", id);
    for (const c of convs) {
      const { data: conv } = await db.from("conversations").select("lead_id").eq("id", c).maybeSingle();
      await db.from("escalations").delete().eq("conversation_id", c);
      await db.from("messages").delete().eq("conversation_id", c);
      await db.from("conversations").delete().eq("id", c);
      if (conv?.lead_id) { await db.from("escalations").delete().eq("lead_id", conv.lead_id); await db.from("leads").delete().eq("id", conv.lead_id); }
    }
  }
  return summarize(out);
}
