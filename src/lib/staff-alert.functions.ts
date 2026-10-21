// Staff alert email for a real (non-practice) escalation. Signed-in members only; reads via RLS.
// Sent to the business email on file. Reports "sent" only when the email service accepts it.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const emailStaffAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ escalationId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: e } = await context.supabase.from("escalations")
      .select("id, business_id, ref_code, customer_name, phone, reason, urgency, is_emergency, is_simulation, trigger_message")
      .eq("id", data.escalationId).maybeSingle();
    if (!e) return { ok: false as const, error: "Escalation not found." };
    if (e.is_simulation) return { ok: false as const, error: "Practice records never send staff emails." };
    const { data: b } = await context.supabase.from("businesses").select("name, email").eq("id", e.business_id).maybeSingle();
    const to = b?.email?.trim();
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.endsWith(".example")) return { ok: false as const, error: "Add a real staff email in Settings first." };
    const { sendTemplateEmail } = await import("./email-templates/send-email");
    try {
      const r = await sendTemplateEmail("staff-escalation-alert", to, {
        idempotencyKey: `staff-escalation-alert-${e.id}`,
        templateData: { businessName: b?.name, refCode: e.ref_code, customerName: e.customer_name, phone: e.phone, reason: e.reason, urgency: e.urgency, isEmergency: e.is_emergency, triggerMessage: e.trigger_message?.slice(0, 600), link: `https://cyralune.app/escalations/${e.id}` },
      });
      if (!r.sent) return { ok: false as const, error: "That address has unsubscribed or bounced, so no email was sent." };
      return { ok: true as const, to };
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const msg = code === "domain_not_verified" ? "The sender address is still being verified, so no email was sent yet." : "The email could not be sent right now.";
      console.error("[staff-alert] send failed", code ?? String(err));
      return { ok: false as const, error: msg };
    }
  });
