# Practice booking and dashboard isolation

## Findings (from current code)
- `book_slot` (DB function) checks tenant, address, service, past, overlap, lead already booked, then sets `availability_slots.is_booked = true`. It never compares the lead's practice/real mode with the slot — a practice lead can take a real open time.
- `availability_slots` has no practice/real flag. `engine.server.ts` (`getAvailableSlots`, `bookSlot`, lines ~85–110) reads all slots and all appointments for the business, so practice appointments also block real availability through the overlap check.
- Simulator scenarios and test suites (`scenarios.server.ts`, `hardening-tests.server.ts`, `reliability-tests.server.ts`, `live-tests.server.ts`) insert their own temporary slots without any mode.
- `business-data.ts`: `leadsQuery`/`appointmentsQuery` already hide practice rows; `escalationsQuery`, `conversationsQuery` and `notificationsQuery` do not. The Dashboard banner, "Open escalations" count and the Escalations queue therefore include practice items.

## 1. Practice booking isolation
Database (one additive migration `0014_practice_slot_isolation`):
- Add `availability_slots.is_simulation boolean NOT NULL DEFAULT false` (all existing slots stay real; no backfill needed — verify with a read query first that no slot is linked only to practice appointments; if any are, report them rather than silently relabel).
- Extend `guard_practice_mode` to `availability_slots`: mode cannot be changed after insert.
- Update `book_slot` (keep every existing check and the row lock) with one new check right after the slot lock: `IF _slot.is_simulation IS DISTINCT FROM _lead.is_simulation THEN return code 'mode_mismatch'`. The lead lock moves before this check. The overlap check is limited to appointments of the same mode, so practice bookings can never block or be blocked by real ones.
- Index `(business_id, is_simulation, starts_at)` on slots.
- Grants/RLS untouched (owner-only slot writes from 0010 still apply).

App code:
- `engine.server.ts`: `getAvailableSlots`/`bookSlot` take a mode (default real) and filter slots and appointments by it. Conversation Core passes practice mode for simulator conversations.
- Practice open times: the simulator gets practice slots created by the trusted server path mirroring the business's real open times on demand (practice copies, marked practice, never touching real rows). Test fixtures create their slots with the matching mode.
- `appointments.tsx` open-times list shows only real slots.

## 2. Dashboard and queue isolation
- `business-data.ts`: `escalationsQuery` and `conversationsQuery` filter `is_simulation = false` (production lists, Dashboard banner, counts, Escalations queue, Conversations page).
- Add `practiceEscalationsQuery` / practice conversation history used only by the Simulator page (and a "Practice" section on the simulator screen reusing existing list markup — no redesign).
- Escalation detail page keeps working for practice records opened from the simulator (still shows the practice badge).
- Notifications: check whether Core writes notifications for practice turns; if it does, stop writing them for practice (no schema change) rather than adding a flag.

## Tests (all run without AI credits)
- `tests/rls/least_privilege.sql` (+~10): practice lead cannot book a real slot (`mode_mismatch`, slot stays open); real lead cannot book a practice slot; practice booking marks only the practice slot; practice appointment does not cause overlap rejection for a real booking at the same time; slot mode cannot be flipped by owner or staff; staff still cannot insert slots; business B cannot see/book business A's practice slots.
- Live rules suite: real booking still succeeds, double-book still rejected, real availability unaffected by a practice booking.
- Conversation Core/reliability: simultaneous practice bookings still produce exactly one winner; simulator flow books a practice slot.
- Dashboard data test: with one practice + one real open escalation, production query returns only the real one; practice query returns only the practice one.
- Then: rules 118, staff 34, Core 30, RLS suite, typecheck, production build. Test R and the AI simulator suite stay unrun (need credits).

## Verification without AI credits
Every suite above is deterministic (no AI calls). The RLS suite runs via the self-undoing transaction method used before. The simulator booking path is exercised by the existing non-AI Core tests, which call Core with the mocked AI seam.

## Risks
- `book_slot` is replaced with `CREATE OR REPLACE`; a mistake there breaks real bookings — mitigated by keeping the body identical apart from the two marked changes and running the live booking tests immediately.
- Existing 3 practice appointments currently hold real slots marked booked. Fixing that is a data change (freeing those slots), done only after showing you the exact rows, not inside the migration.
- The deployed app keeps working during the migration: new column has a default and older code does not pass a mode (treated as real).
- Escalations/Conversations pages will show fewer items once practice records are hidden; that is the intended change.
