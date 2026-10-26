// Pure: decides service area + emergency flag for an inquiry using the deterministic rules engine core.
import { checkServiceAreaCore, evaluateEmergencyCore, type RuleRow } from "@/lib/rules-engine/core";

export function assessInquiry(zips: string[], rules: RuleRow[], zip: string, service: string, description: string) {
  const area = checkServiceAreaCore(zips, zip);
  const em = evaluateEmergencyCore(rules, `${service}. ${description}`);
  return {
    inArea: area.allowed,
    emergencyRuleId: em.emergency ? em.rule.ruleId : null,
    urgency: em.emergency ? "Urgent" : "Normal",
  } as const;
}
