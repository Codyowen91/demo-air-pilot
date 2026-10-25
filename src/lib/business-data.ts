// Browser-side data access. All reads go through the signed-in user's session,
// so Row Level Security limits results to businesses the user is a member of.
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Urgency } from "@/lib/demo-data";

async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

export const businessQuery = queryOptions({
  queryKey: ["business"],
  queryFn: async () => {
    // Links the first signed-in owner to the demo business (no-op afterwards).
    await supabase.rpc("claim_demo_business");
    const { data, error } = await supabase
      .from("businesses")
      .select("*")
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  },
});

export const leadsQuery = (businessId: string) =>
  queryOptions({
    queryKey: ["leads", businessId],
    queryFn: () =>
      must(
        supabase.from("leads").select("*").eq("business_id", businessId).eq("is_simulation", false).order("received_at", { ascending: false }),
      ),
  });

export const conversationsQuery = (businessId: string) =>
  queryOptions({
    queryKey: ["conversations", businessId],
    queryFn: () =>
      must(
        supabase
          .from("conversations")
          .select("*, messages(*)")
          .eq("business_id", businessId)
          .eq("is_simulation", false) // practice conversations stay in the Simulator only
          .order("last_active_at", { ascending: false }),
      ),
  });

export const appointmentsQuery = (businessId: string) =>
  queryOptions({
    queryKey: ["appointments", businessId],
    queryFn: () =>
      must(
        supabase.from("appointments").select("*").eq("business_id", businessId).eq("is_simulation", false).order("starts_at"),
      ),
  });

export const escalationsQuery = (businessId: string) =>
  queryOptions({
    queryKey: ["escalations", businessId],
    queryFn: () =>
      must(
        supabase.from("escalations").select("*").eq("business_id", businessId).eq("is_simulation", false).order("raised_at", { ascending: false }),
      ),
  });

export const escalationQuery = (id: string) =>
  queryOptions({
    queryKey: ["escalation", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("escalations").select("*").eq("id", id).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });

export const servicesQuery = (businessId: string) =>
  queryOptions({
    queryKey: ["services", businessId],
    queryFn: () =>
      must(supabase.from("services").select("*").eq("business_id", businessId).order("sort_order")),
  });

export const rulesQuery = (businessId: string) =>
  queryOptions({
    queryKey: ["rules", businessId],
    queryFn: () =>
      must(
        supabase.from("business_rules").select("*").eq("business_id", businessId).order("priority"),
      ),
  });

export const notificationsQuery = (businessId: string) =>
  queryOptions({
    queryKey: ["notifications", businessId],
    queryFn: () =>
      must(
        supabase
          .from("notifications")
          .select("*")
          .eq("business_id", businessId)
          .order("created_at", { ascending: false })
          .limit(6),
      ),
  });

// Real open times only: practice copies made for the simulator must never show here.
export const realSlotsQuery = (businessId: string) =>
  queryOptions({
    queryKey: ["open-slots", businessId],
    queryFn: () =>
      must(
        supabase
          .from("availability_slots")
          .select("id, starts_at, ends_at, is_booked")
          .eq("business_id", businessId)
          .eq("is_simulation", false)
          .gte("starts_at", new Date().toISOString())
          .order("starts_at")
          .limit(40),
      ),
  });

export const asUrgency = (u: string) => (["Urgent", "High", "Normal", "Low"].includes(u) ? u : "Normal") as Urgency;

export function timeAgo(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

export function fmtDate(iso: string, tz: string) {
  return new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: tz });
}

export function fmtTime(iso: string, tz: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz });
}
