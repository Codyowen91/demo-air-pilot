<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Business decisions (service area, hours, services/prices, emergencies, escalation, availability, booking) go through the deterministic rules engine in `src/lib/rules-engine/` (pure `core.ts`, server-only `engine.server.ts`, RPC wrappers in `src/lib/rules-engine.functions.ts`) — AI may extract inputs but must never decide or override these. Why: stored business data is the only source of truth.
- Booking is done atomically by the `book_slot` database function (row lock + unique active-slot index). Why: prevents double booking under concurrency.
- Emergency/escalation rules match only on stored `business_rules.keywords`, plus optional `context_keywords` (one must also appear) and `condition_type`/`condition_value` (an explicitly stated, location-labelled °F temperature; missing = unconfirmed, never assumed); price ranges use `services.price_max`; quote-required base_price is a starting price only. Why: deterministic, no inference from free text.
- AI receptionist simulator (`src/lib/simulator/`) runs extraction → rules engine → verified statements → AI phrasing → deterministic reply validator; any AI failure or validation issue falls back to the verified statement template. Why: the AI may only phrase engine decisions, never make them.
- Escalations and AI-failure staff follow-ups share the `escalations` table (`kind`); DB triggers keep the original reason/rule/message/decision snapshot read-only, enforce New → In Review/In Progress → Resolved with a required note, audit status changes, block deleting non-simulation escalations, and block editing/deleting messages of real conversations. Why: staff workflow must never rewrite the rules-engine decision or history.
- Every simulator turn re-runs the rules engine on the full conversation; an existing booking never suppresses a new emergency (escalate, keep the appointment untouched, say so). Why: newly revealed safety facts must override ordinary workflow.
- Conversation Core internal state (`conversations.sim_state`: version, processing claim, decisions) is written only through the trusted server connection after an RLS-scoped membership read; DB trigger `guard_conversation_internal_state` rejects any change from `authenticated`/`anon`. Why: clients must not bypass the Core by editing state, claims or versions directly.
- Public website inquiries (`/request/$slug`) go through the public `submitInquiry` server function: shared zod schema + honeypot/fill-time spam check, rules-engine core for service area/emergency, then the service-role-only `submit_web_inquiry` DB function (idempotent per submission, 10-min same-contact dedupe, hourly cap, always real leads). Anon/authenticated cannot call it or write `web_inquiries`. Why: no anonymous table access, one atomic write path.
