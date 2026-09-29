import { useSuspenseQuery } from "@tanstack/react-query";
import { businessQuery } from "@/lib/business-data";

/** Current business for the signed-in owner. Only valid under the authenticated layout. */
export function useBusiness() {
  const { data } = useSuspenseQuery(businessQuery);
  if (!data) throw new Error("No business access");
  return data;
}
