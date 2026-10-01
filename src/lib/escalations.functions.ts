// Staff review workflow test runner. Signed-in members only; uses the caller's RLS-scoped client.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { runReviewTests } from "./escalations/review-tests.server";

export const runEscalationReviewTests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ businessId: z.string().uuid() }).parse(d))
  .handler(({ data, context }) => runReviewTests(context.supabase, context.userId, data.businessId));
