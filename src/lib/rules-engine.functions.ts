// Authoritative rules-engine server functions. Every call requires a signed-in
// session; data access uses the caller's RLS-scoped client.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import * as eng from "./rules-engine/engine.server";
import { runLiveTests } from "./rules-engine/live-tests.server";
import { runUnitTests, summarize } from "./rules-engine/tests";

const biz = z.object({ businessId: z.string().uuid() });

export const checkServiceArea = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => biz.extend({ zip: z.string().max(20) }).parse(d)).handler(({ data, context }) =>
  eng.checkServiceArea(context.supabase, context.userId, data.businessId, data.zip));

export const checkBusinessHours = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => biz.extend({ dateTime: z.string().max(40) }).parse(d)).handler(({ data, context }) =>
  eng.checkBusinessHours(context.supabase, context.userId, data.businessId, data.dateTime));

export const getService = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => biz.extend({ serviceName: z.string().max(200) }).parse(d)).handler(({ data, context }) =>
  eng.getService(context.supabase, context.userId, data.businessId, data.serviceName));

export const getPrice = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => biz.extend({ serviceName: z.string().max(200) }).parse(d)).handler(({ data, context }) =>
  eng.getPrice(context.supabase, context.userId, data.businessId, data.serviceName));

export const evaluateEmergency = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => biz.extend({ message: z.string().max(4000) }).parse(d)).handler(({ data, context }) =>
  eng.evaluateEmergency(context.supabase, context.userId, data.businessId, data.message));

export const evaluateEscalation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => biz.extend({ message: z.string().max(4000) }).parse(d)).handler(({ data, context }) =>
  eng.evaluateEscalation(context.supabase, context.userId, data.businessId, data.message));

export const getAvailableSlots = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => biz.extend({ date: z.string().max(20) }).parse(d)).handler(({ data, context }) =>
  eng.getAvailableSlots(context.supabase, context.userId, data.businessId, data.date));

export const bookSlot = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => biz.extend({ leadId: z.string().uuid(), slotId: z.string().uuid(), address: z.string().max(300) }).parse(d)).handler(({ data, context }) =>
  eng.bookSlot(context.supabase, context.userId, data.businessId, data.leadId, data.slotId, data.address));

export const runRulesTestSuite = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => biz.parse(d)).handler(async ({ data, context }) => {
  const unit = runUnitTests();
  const live = await runLiveTests(context.supabase, context.userId, data.businessId);
  return summarize([...unit, ...live]);
});
