// PUBLIC server functions for the website inquiry form (no sign-in).
// Security: inputs are validated here; all reads/writes use the trusted server connection loaded
// inside the handler and return only non-sensitive fields. Leads are always REAL (never practice).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { inquirySchema, spamReason } from "./inquiry/schema";
import { assessInquiry } from "./inquiry/assess";

const GENERIC = "We couldn't send your request right now. Please call the business directly.";

export const getInquiryForm = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ slug: z.string().trim().regex(/^[a-z0-9-]{2,60}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: b } = await supabaseAdmin.from("businesses").select("id, name").eq("slug", data.slug).maybeSingle();
    if (!b) return null;
    const { data: s } = await supabaseAdmin.from("services").select("name").eq("business_id", b.id).eq("is_active", true).order("sort_order");
    return { name: b.name, services: (s ?? []).map((x) => x.name) };
  });

export type InquiryResult =
  | { ok: true; refCode: string; inArea: boolean; duplicate: boolean }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export const submitInquiry = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => d)
  .handler(async ({ data: raw }): Promise<InquiryResult> => {
    const parsed = inquirySchema.safeParse(raw);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
      return { ok: false, error: "Please check the highlighted fields.", fieldErrors };
    }
    const d = parsed.data;
    const spam = spamReason(d);
    if (spam) { console.warn("[inquiry] rejected as automated", spam); return { ok: false, error: "Please wait a moment and try again." }; }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      const { data: b } = await supabaseAdmin.from("businesses").select("id, name, email, service_area_zips").eq("slug", d.slug).maybeSingle();
      if (!b) return { ok: false, error: GENERIC };
      const [{ data: services }, { data: rules }] = await Promise.all([
        supabaseAdmin.from("services").select("name").eq("business_id", b.id).eq("is_active", true),
        supabaseAdmin.from("business_rules").select("id, rule_type, description, priority, is_active, keywords, action, condition_type, condition_value, context_keywords").eq("business_id", b.id),
      ]);
      const allowed = new Set([...(services ?? []).map((s) => s.name), "Other"]);
      if (!allowed.has(d.service)) return { ok: false, error: "Please check the highlighted fields.", fieldErrors: { service: "Choose a service from the list" } };
      const a = assessInquiry(b.service_area_zips, rules ?? [], d.zip, d.service, d.description);

      const { data: res, error } = await supabaseAdmin.rpc("submit_web_inquiry", {
        _slug: d.slug, _submission_id: d.submissionId, _name: d.name, _contact_method: d.contactMethod,
        _contact_value: d.contact, _service: d.service, _zip: d.zip, _address: d.address, _description: d.description,
        _in_area: a.inArea, _urgency: a.urgency, _emergency_rule_id: a.emergencyRuleId as string,
      });
      if (error) { console.error("[inquiry] save failed", error.code); return { ok: false, error: GENERIC }; }
      const r = res as { ok: boolean; code?: string; duplicate?: boolean; ref_code?: string; inquiry_id?: string };
      if (!r.ok) return { ok: false, error: r.code === "busy" ? "We're receiving a lot of requests. Please try again later or call the business." : GENERIC };

      if (!r.duplicate && r.inquiry_id) await notifyOwner(supabaseAdmin, r.inquiry_id, b, r.ref_code!, d.service, a.inArea, !!a.emergencyRuleId);
      return { ok: true, refCode: r.ref_code!, inArea: a.inArea, duplicate: !!r.duplicate };
    } catch (e) {
      console.error("[inquiry] unexpected", String(e));
      return { ok: false, error: GENERIC };
    }
  });

// Email failure never fails the submission; notified_at is set only after the email service accepts it.
async function notifyOwner(admin: any, inquiryId: string, b: { name: string; email: string | null }, refCode: string, service: string, inArea: boolean, emergency: boolean) {
  const to = b.email?.trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.endsWith(".example")) { console.warn("[inquiry] no valid business email; saved without email"); return; }
  try {
    const { sendTemplateEmail } = await import("./email-templates/send-email");
    const r = await sendTemplateEmail("staff-new-inquiry", to, {
      idempotencyKey: `staff-new-inquiry-${inquiryId}`,
      templateData: { businessName: b.name, refCode, service, inArea, possibleEmergency: emergency, link: "https://cyralune.app/leads" },
    });
    if (r.sent) await admin.from("web_inquiries").update({ notified_at: new Date().toISOString() }).eq("id", inquiryId);
    else console.warn("[inquiry] owner email suppressed");
  } catch (e) {
    console.error("[inquiry] owner email failed", (e as { code?: string })?.code ?? String(e));
  }
}
