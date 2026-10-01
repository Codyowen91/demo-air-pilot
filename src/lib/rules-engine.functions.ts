// Authoritative rules-engine server functions. Every call requires a signed-in
// session; data access uses the caller's RLS-scoped client.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import * as eng from "./rules-engine/engine.server";
import { runLiveTests } from "./rules-engine/live-tests.server";
import { runUnitTests, summarize } from "./rules-engine/tests";

const biz = z.object({ businessId: z.string().uuid() });
const fn = <S extends z.ZodTypeAny>(schema: S) =>
  createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => schema.parse(d) as z.infer<S>);

export const checkServiceArea = fn(biz.extend({ zip: z.string().max(20) })).handler(({ data, context }) =>
  eng.checkServiceArea(context.supabase, context.userId, data.businessId, data.zip));

export const checkBusinessHours = fn(biz.extend({ dateTime: z.string().max(40) })).handler(({ data, context }) =>
  eng.checkBusinessHours(context.supabase, context.userId, data.businessId, data.dateTime));

export const getService = fn(biz.extend({ serviceName: z.string().max(200) })).handler(({ data, context }) =>
  eng.getService(context.supabase, context.userId, data.businessId, data.serviceName));

export const getPrice = fn(biz.extend({ serviceName: z.string().max(200) })).handler(({ data, context }) =>
  eng.getPrice(context.supabase, context.userId, data.businessId, data.serviceName));

export const evaluateEmergency = fn(biz.extend({ message: z.string().max(4000) })).handler(({ data, context }) =>
  eng.evaluateEmergency(context.supabase, context.userId, data.businessId, data.message));

export const evaluateEscalation = fn(biz.extend({ message: z.string().max(4000) })).handler(({ data, context }) =>
  eng.evaluateEscalation(context.supabase, context.userId, data.businessId, data.message));

export const getAvailableSlots = fn(biz.extend({ date: z.string().max(20) })).handler(({ data, context }) =>
  eng.getAvailableSlots(context.supabase, context.userId, data.businessId, data.date));

export const bookSlot = fn(biz.extend({ leadId: z.string().uuid(), slotId: z.string().uuid() })).handler(({ data, context }) =>
  eng.bookSlot(context.supabase, context.userId, data.businessId, data.leadId, data.slotId));

export const runRulesTestSuite = fn(biz).handler(async ({ data, context }) => {
  const unit = runUnitTests();
  const live = await runLiveTests(context.supabase, context.userId, data.businessId);
  return summarize([...unit, ...live]);
});
