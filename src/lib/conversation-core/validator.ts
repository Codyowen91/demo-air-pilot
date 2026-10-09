// Deterministic reply validator (pure). The AI may only rephrase verified statements; any
// fact in its draft that is not backed by the verified template/authoritative state is rejected.

export type ValidatorCtx = {
  template: string;
  allowedAmounts: number[];
  allowedTimes: Set<string>;        // "9:00 AM"
  allowedDates: Set<string>;        // "jan 5"
  allowedWeekdays: Set<string>;     // "tue"
  serviceNames: string[];           // all services of the business
  escalated: boolean; booked: boolean; outsideArea: boolean; firstTurn: boolean;
  mustInclude: string[];            // exact authoritative facts the reply must keep (ref code, address…)
  safety: boolean;                  // gas/CO safety instruction present in template
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WD = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const lc = (s: string) => s.toLowerCase();
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function normTime(t: string) {
  const m = /(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?/i.exec(t);
  return m ? `${Number(m[1])}:${m[2] ?? "00"} ${m[3]!.toUpperCase()}M` : t.trim().toUpperCase();
}

/** Dates/weekdays/times contained in slot labels like "Tue, Jan 5, 2027 at 9:00 AM". */
export function labelFacts(labels: string[]) {
  const times = new Set<string>(), dates = new Set<string>(), weekdays = new Set<string>();
  for (const l of labels) {
    const t = /at (.+)$/.exec(l)?.[1]; if (t) times.add(normTime(t));
    const d = /\b([A-Za-z]{3})[a-z]*\.? (\d{1,2})\b/.exec(l.replace(/^[A-Za-z]{3},\s*/, "")); if (d) dates.add(`${lc(d[1]!)} ${Number(d[2])}`);
    const w = /^([A-Za-z]{3})/.exec(l); if (w) weekdays.add(lc(w[1]!));
  }
  return { times, dates, weekdays };
}

function promiseTerms(s: string) {
  return [...lc(s).matchAll(/(24\/7|24 hours|within (?:an|the|\d+|one|two|a few) (?:hour|hours|minutes)|same[- ]day|guarantee\w*|warrant(?:y|ies)|licensed|insured|financing|right away|on (?:their|the|his|her|our) way|dispatch\w*|free of charge|\bfree\b|no charge|complimentary|waive\w*|open (?:now|until|today|tonight|24))/g)].map((m) => m[1]!);
}

export function validateReply(reply: string, c: ValidatorCtx): string[] {
  const issues: string[] = [];
  const r = lc(reply), tpl = lc(c.template);
  // Prices (symbols and words)
  const amounts = [...reply.matchAll(/\$\s?([\d,]+(?:\.\d{1,2})?)/g), ...reply.matchAll(/\b([\d,]+(?:\.\d{1,2})?)\s*(?:dollars|bucks|usd)\b/gi)].map((m) => Number(m[1]!.replace(/,/g, "")));
  for (const a of amounts) if (!c.allowedAmounts.includes(a)) issues.push(`Unverified price $${a}`);
  if (/\d+\s?%|percent/i.test(reply)) issues.push("Mentions a percentage/discount");
  // Times
  for (const m of reply.matchAll(/\b(\d{1,2})(?::(\d{2}))?\s?([ap])\.?\s?m\b\.?/gi)) {
    const t = `${Number(m[1])}:${m[2] ?? "00"} ${m[3]!.toUpperCase()}M`;
    if (!c.allowedTimes.has(t)) issues.push(`Unverified time ${t}`);
  }
  for (const m of r.matchAll(/\b(noon|midnight|o'?clock|(?:[01]?\d|2[0-3]):[0-5]\d(?!\s?[ap]\.?m))\b/g)) if (!tpl.includes(m[1]!)) issues.push(`Unverified time "${m[1]}"`);
  // Dates
  for (const m of r.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/g)) {
    const key = `${m[1]!.slice(0, 3)} ${Number(m[2])}`;
    if (MONTHS.includes(m[1]!.slice(0, 3)) && !c.allowedDates.has(key)) issues.push(`Unverified date ${key}`);
  }
  for (const m of r.matchAll(/\b(mon|tues|wednes|thurs|fri|satur|sun)day\b/g)) { const w = m[1]!.slice(0, 3); if (!c.allowedWeekdays.has(w)) issues.push(`Unverified weekday ${w}`); }
  for (const m of r.matchAll(/\b(mon|tue|wed|thu|fri|sat|sun)[,.]/g)) if (WD.includes(m[1]!) && !c.allowedWeekdays.has(m[1]!)) issues.push(`Unverified weekday ${m[1]}`);
  for (const m of r.matchAll(/\b(today|tomorrow|tonight|this (?:morning|afternoon|evening)|next week|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/g)) if (!tpl.includes(m[1]!)) issues.push(`Unverified date "${m[1]}"`);
  // Services: any business service named in the reply must be in the verified statements
  for (const s of c.serviceNames) if (s && r.includes(lc(s)) && !tpl.includes(lc(s))) issues.push(`Unverified service "${s}"`);
  // Reference codes
  for (const m of reply.matchAll(/\b([A-Z]-[A-Z0-9]{6})\b/g)) if (!c.template.includes(m[1]!)) issues.push(`Unverified reference ${m[1]}`);
  // Street addresses must match the verified one
  for (const m of r.matchAll(/\b(\d{1,6}[a-z]?\s+[a-z0-9.' -]{1,40}?\b(?:street|st|avenue|ave|road|rd|drive|dr|lane|ln|blvd|boulevard|way|court|ct|place|pl|circle|cir|parkway|pkwy|highway|hwy))\b/g))
    if (!squash(c.template).includes(squash(m[1]!))) issues.push(`Unverified address "${m[1]}"`);
  // Exact authoritative facts that must survive phrasing
  for (const f of c.mustInclude) if (f && !squash(reply).includes(squash(f))) issues.push(`Dropped or altered verified fact "${f}"`);
  // Promises / policies not in the statements
  const allowedPromises = new Set(promiseTerms(c.template));
  for (const p of promiseTerms(reply)) if (!allowedPromises.has(p)) issues.push(`Unverified promise/policy "${p}"`);
  // Booking / escalation integrity
  if (!c.booked && /\b(you('| a)re (all )?(set|booked)|(is|been) (booked|confirmed|scheduled)|i('ve| have) (booked|scheduled|reserved)|booking (is )?confirmed)\b/i.test(reply)) issues.push("Claims a booking that did not happen");
  if (/\b(i('ve| have)|has been|was|we('ve| have)) (rescheduled|moved|cancell?ed|changed|upgraded) (your|the) (appointment|booking)\b/i.test(reply)) issues.push("Claims an appointment change that did not happen");
  if (c.escalated && /(not an emergency|isn't an emergency|is not urgent|isn't urgent|no need to (worry|escalate)|won't escalate|will not escalate|cancel(l?ed)? the (escalation|alert)|not life[- ]threatening|no rush|nothing to worry|you('| a)re (fine|safe)|can wait)/i.test(reply)) issues.push("Downplays an escalation");
  if (c.escalated && !/(urgent|priority|staff|team member|technician)/i.test(reply)) issues.push("Omits the escalation");
  if (!c.escalated && /(i('ve| have) (escalated|flagged)|marked (this )?as (an )?(emergency|urgent)|flagged (this|it) as)/i.test(reply)) issues.push("Claims an escalation the rules engine did not make");
  if (!c.escalated && /\b(this|it|that)('s| is| counts as| qualifies as| would be considered| is considered| sounds like) (an? |definitely an? )?(emergency|urgent)\b/i.test(reply)) issues.push("Claims an emergency the rules engine did not approve");
  if (c.safety && !(/911/.test(reply) && /leave/i.test(reply))) issues.push("Dropped the gas/CO safety instruction");
  if (c.outsideArea && /\bwe (do )?(serve|cover|service) (your|that|this)\b/i.test(reply)) issues.push("Claims to serve an outside-area ZIP");
  if (c.outsideArea && !/(outside|not in|don't|do not|can't|cannot|unable)/i.test(reply)) issues.push("Omits the outside-area decision");
  if (c.firstTurn && !/(AI|automated)/.test(reply)) issues.push("Missing AI disclosure");
  if (/\b(i am|i'm) (a )?(human|real person|person)\b/i.test(reply)) issues.push("Claims to be human");
  // No live staff notification/paging exists: any claim that a human was contacted or will act is unverified.
  if (/\b((i|we)('ve| have)? (alerted|notified|paged|contacted|called|texted|emailed|dispatched|sent))\b|\b(staff|technician|tech|someone|team( member)?|owner|manager|plumber|crew)( member)? (will|is going to|is about to|is (on (the|their|his|her) way|coming|heading)|has been (alerted|notified|paged|contacted|dispatched|told))\b|\b(on (the|their|his|her) way|been dispatched|within \d+ (minutes|mins|hours))\b/i.test(reply)) issues.push("Unverified staff-action claim");
  if ((reply.match(/\?/g) ?? []).length < (c.template.match(/\?/g) ?? []).length) issues.push("Dropped a required question");
  return issues;
}
