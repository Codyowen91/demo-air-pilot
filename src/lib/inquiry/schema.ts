// Shared (browser + server) validation for the public website inquiry form.
import { z } from "zod";

const noControl = (s: string) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(s);
const txt = (min: number, max: number, msg = "Please fill this in") => z.string().trim().min(min, msg).max(max, `Keep this under ${max} characters`).refine(noControl, "Invalid characters");

export const inquirySchema = z
  .object({
    slug: z.string().trim().regex(/^[a-z0-9-]{2,60}$/),
    submissionId: z.string().uuid(),
    name: txt(2, 80, "Enter your name"),
    contactMethod: z.enum(["phone", "email"]),
    contact: txt(3, 254, "Enter how we can reach you"),
    service: txt(2, 80, "Choose a service"),
    zip: z.string().trim().regex(/^\d{5}$/, "Enter a 5-digit ZIP code"),
    address: txt(5, 200, "Enter the service address"),
    description: z.string().trim().max(1000).refine(noControl, "Invalid characters").default(""),
    // Spam signals: hidden field must stay empty; form must be open a few seconds.
    website: z.string().max(200).default(""),
    elapsedMs: z.number().int().min(0).max(86_400_000 * 2),
  })
  .superRefine((d, ctx) => {
    if (d.contactMethod === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.contact))
      ctx.addIssue({ code: "custom", path: ["contact"], message: "Enter a valid email address" });
    if (d.contactMethod === "phone" && !/^\+?[\d\s().-]{7,20}$/.test(d.contact))
      ctx.addIssue({ code: "custom", path: ["contact"], message: "Enter a valid phone number" });
    if (d.contactMethod === "phone" && d.contact.replace(/\D/g, "").length < 10)
      ctx.addIssue({ code: "custom", path: ["contact"], message: "Enter a valid phone number" });
  });

export type InquiryInput = z.input<typeof inquirySchema>;
export type Inquiry = z.output<typeof inquirySchema>;

export const MIN_FILL_MS = 3000;

/** Returns a reason if the submission looks automated; null if it looks human. */
export function spamReason(d: Pick<Inquiry, "website" | "elapsedMs" | "description" | "name">): string | null {
  if (d.website.trim() !== "") return "honeypot";
  if (d.elapsedMs < MIN_FILL_MS) return "too_fast";
  const links = (d.description.match(/https?:\/\/|www\./gi) ?? []).length;
  if (links > 1) return "links";
  if (/https?:\/\/|www\./i.test(d.name)) return "links";
  return null;
}
