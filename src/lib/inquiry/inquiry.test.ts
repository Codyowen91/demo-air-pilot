// @ts-nocheck
import { test, expect } from "bun:test";
import { inquirySchema, spamReason } from "./schema";
import { assessInquiry } from "./assess";

const ok = { slug: "demo-air-hvac", submissionId: "11111111-1111-4111-8111-111111111111", name: "Jane Doe", contactMethod: "phone", contact: "(512) 555-0123", service: "AC repair", zip: "78701", address: "12 Main St, Austin", description: "AC blowing warm", website: "", elapsedMs: 8000 };

test("valid submission parses", () => { expect(inquirySchema.safeParse(ok).success).toBe(true); });
test("rejects bad ZIP", () => { expect(inquirySchema.safeParse({ ...ok, zip: "7870" }).success).toBe(false); });
test("rejects bad email", () => { expect(inquirySchema.safeParse({ ...ok, contactMethod: "email", contact: "nope" }).success).toBe(false); });
test("rejects short phone", () => { expect(inquirySchema.safeParse({ ...ok, contact: "555-0123" }).success).toBe(false); });
test("rejects overlong description", () => { expect(inquirySchema.safeParse({ ...ok, description: "x".repeat(1001) }).success).toBe(false); });
test("rejects missing name and address", () => { expect(inquirySchema.safeParse({ ...ok, name: " ", address: "" }).success).toBe(false); });
test("rejects bad submission id", () => { expect(inquirySchema.safeParse({ ...ok, submissionId: "x" }).success).toBe(false); });
test("spam: honeypot filled", () => { expect(spamReason({ ...ok, website: "http://x" })).toBe("honeypot"); });
test("spam: submitted under 3s", () => { expect(spamReason({ ...ok, elapsedMs: 900 })).toBe("too_fast"); });
test("spam: multiple links", () => { expect(spamReason({ ...ok, description: "http://a http://b" })).toBe("links"); });
test("human submission passes spam check", () => { expect(spamReason(ok)).toBe(null); });

const rules = [{ id: "r-gas", rule_type: "emergency", description: "Gas smell", priority: 1, is_active: true, keywords: ["gas smell"], action: "escalate", condition_type: "none", condition_value: null, context_keywords: [] }];
test("in-area ZIP from stored list", () => { expect(assessInquiry(["78701"], rules, "78701", "AC repair", "").inArea).toBe(true); });
test("outside-area ZIP flagged", () => { expect(assessInquiry(["78701"], rules, "10001", "AC repair", "").inArea).toBe(false); });
test("stored emergency rule marks Urgent", () => {
  const a = assessInquiry(["78701"], rules, "78701", "Other", "there is a gas smell in the kitchen");
  expect(a.urgency).toBe("Urgent"); expect(a.emergencyRuleId).toBe("r-gas");
});
test("negated emergency is not Urgent", () => { expect(assessInquiry(["78701"], rules, "78701", "Other", "no gas smell at all").urgency).toBe("Normal"); });
