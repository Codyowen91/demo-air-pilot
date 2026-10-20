// AI reply draft for staff reviewing an escalation. Signed-in members only; reads via RLS.
// The draft is never sent and never changes any record — staff copy and edit it themselves.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkStaffDraft } from "./staff-draft/check";

const INSTRUCTIONS = `You draft a short, warm follow-up message that a human staff member at an HVAC company may send to a customer.
Rules: Use only facts in the conversation. Never state prices, times, days, dates, availability or bookings.
Never say anyone was contacted, notified, dispatched or is on the way. Never make guarantees.
If gas smell or carbon monoxide is mentioned, tell the customer to leave the home and call 911 or the gas utility.
Ask for any missing detail the customer did not give (name, phone, service address). Plain text, under 90 words.`;

export const draftStaffReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ escalationId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: e } = await context.supabase.from("escalations").select("id, conversation_id, reason").eq("id", data.escalationId).maybeSingle();
    if (!e?.conversation_id) return { ok: false as const, error: "No conversation is linked to this record." };
    const { data: msgs } = await context.supabase.from("messages").select("sender, body, sent_at").eq("conversation_id", e.conversation_id).order("sent_at").limit(40);
    if (!msgs?.length) return { ok: false as const, error: "The conversation has no messages." };
    const transcript = msgs.map((m) => `${m.sender === "ai" ? "Receptionist" : "Customer"}: ${m.body}`).join("\n");
    const { callAi, AiError } = await import("./simulator/ai.server");
    try {
      const text = (await callAi({ instructions: INSTRUCTIONS, input: [{ role: "user", content: `Escalation reason: ${e.reason ?? "unknown"}\n\nConversation:\n${transcript}\n\nWrite the draft.` }] })).trim();
      const issues = checkStaffDraft(text);
      if (issues.length) return { ok: false as const, error: `The draft was withheld because it ${issues.join(", ")}. Please write the reply yourself.` };
      return { ok: true as const, draft: text };
    } catch (err) {
      const kind = err instanceof AiError ? err.kind : "provider";
      const msg = kind === "credits" ? "AI credits are used up, so no draft could be written." : kind === "rate_limited" ? "The AI service is busy. Try again in a minute." : "The AI service is unavailable right now.";
      return { ok: false as const, error: msg };
    }
  });
