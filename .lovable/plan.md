# Least-privilege test fixture fix and practice-progress tampering finding

Plan mode is working. Nothing was edited; only read-only database queries ran.

## Findings (with evidence)

1. **Fixture fix.** The live constraint `conversations_channel_check` allows only `'Missed call text-back'`, `'Web chat'`, `'After-hours call'`, `'AI simulator'` (migrations 0000 line 96 and 0005 line 4). `tests/rls/least_privilege.sql` line 19 uses `'web'`. The fix is to change that one value to `'Web chat'`.

2. **Running the suite.** The file wraps everything in `BEGIN ... ROLLBACK`, so it keeps no data. Run it from the sandbox with:
   `psql -v ON_ERROR_STOP=1 -f tests/rls/least_privilege.sql`
   It needs at least one owner row in `business_members`; the demo business already has one. Pass means every row reads `PASS` and the `passed` count equals `total`.

3. **Practice progress (`sim_state`) can be tampered with: yes.**
   - Policy `Members update` on `conversations`: `USING/WITH CHECK is_business_member(business_id)`. That lets any member, staff included, update any column.
   - Trigger `guard_conversation_mode` blocks changes only to `is_simulation` and `business_id`. Nothing protects `sim_state`.
   - There are no column-level restrictions on `sim_state` for `authenticated`.
   - So any signed-in member can call `UPDATE conversations SET sim_state = ...` for their own business's conversations, including real ones, and skip past Conversation Core. Other businesses' conversations stay out of reach.

## Smallest next corrections

A. Change line 19 of the test file to `'Web chat'`, then run the command above and report the PASS/FAIL count.

B. In a later, separate step, add one migration that extends `guard_conversation_mode` to reject `sim_state` changes unless they come from the server's trusted path. Options: allow changes only when `current_user` is the service role, or revoke UPDATE on `sim_state` from `authenticated` and let a SECURITY DEFINER function do the writes. Add a test case: `staff: cannot edit sim_state` should return `err`. First confirm which client the Conversation Core uses to write `sim_state`, so the server writes keep working.
