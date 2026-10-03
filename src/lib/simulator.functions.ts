// AI receptionist simulator server functions. Signed-in members only; all data access
// uses the caller's RLS-scoped client. AI credentials stay on the server.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { runTurn } from "./simulator/pipeline.server";
import { runScenario } from "./simulator/scenarios.server";

export const sendSimMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ businessId: z.string().uuid(), conversationId: z.string().uuid().nullable(), message: z.string().trim().min(1).max(1000) }).parse(d))
  .handler(({ data, context }) => runTurn(context.supabase, context.userId, data.businessId, data.conversationId, data.message));

export const runSimScenario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ businessId: z.string().uuid(), index: z.number().int().min(0).max(100) }).parse(d))
  .handler(({ data, context }) => runScenario(context.supabase, context.userId, data.businessId, data.index));

export const runHardeningSuite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ businessId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { runHardeningTests } = await import("./conversation-core/hardening-tests.server");
    return runHardeningTests(context.supabase, context.userId, data.businessId);
  });
