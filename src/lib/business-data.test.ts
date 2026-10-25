// @ts-nocheck
// Regression: every real-customer list must ask the database for real records only.
import { mock, test, expect } from "bun:test";

const calls: Record<string, [string, unknown][]> = {};
function builder(table: string) {
  calls[table] = [];
  const b: any = {
    select: () => b, order: () => b, limit: () => b, gte: () => b,
    eq: (col: string, val: unknown) => { calls[table].push([col, val]); return b; },
    then: (r: any) => r({ data: [], error: null }),
  };
  return b;
}
mock.module("@/integrations/supabase/client", () => ({ supabase: { from: builder, rpc: async () => ({}) } }));

const d = await import("./business-data");
const cases = [
  ["leads", d.leadsQuery], ["conversations", d.conversationsQuery], ["appointments", d.appointmentsQuery],
  ["escalations", d.escalationsQuery], ["availability_slots", d.realSlotsQuery],
] as const;

for (const [table, q] of cases) {
  test(`${table}: real views exclude practice records`, async () => {
    await q("biz-1").queryFn();
    expect(calls[table]).toContainEqual(["is_simulation", false]);
    expect(calls[table]).toContainEqual(["business_id", "biz-1"]);
  });
}
