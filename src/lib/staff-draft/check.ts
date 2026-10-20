// Deterministic safety check for AI-drafted staff replies. A draft is only a suggestion for a human;
// it must not invent prices, times, dates, dispatch or contact claims. Any issue → draft is withheld.
const RULES: [RegExp, string][] = [
  [/\$\s?\d|\b\d+\s?(dollars|usd)\b/i, "mentions a price"],
  [/\b\d{1,2}(:\d{2})?\s?(am|pm)\b|\b\d{1,2}:\d{2}\b/i, "mentions a specific time"],
  [/\b(today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i, "mentions a specific day"],
  [/\b(on (the|their|his|her) way|en route|dispatched|heading (over|your way))\b/i, "claims someone is on the way"],
  [/\b(we|i|staff|team|technician)\s+(have|has|'ve)?\s*(contacted|notified|paged|alerted|called)\b/i, "claims staff were contacted"],
  [/\b(guarantee|guaranteed|promise)\b/i, "makes a guarantee"],
  [/\b(booked|confirmed|scheduled)\b/i, "claims a booking"],
];

export function checkStaffDraft(text: string): string[] {
  const t = text.trim();
  if (!t) return ["empty draft"];
  if (t.length > 1200) return ["draft too long"];
  return RULES.filter(([re]) => re.test(t)).map(([, why]) => why);
}
