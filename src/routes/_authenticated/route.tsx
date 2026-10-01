import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { businessQuery } from "@/lib/business-data";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(businessQuery),
  pendingComponent: () => (
    <div className="grid min-h-screen place-items-center bg-paper font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
      Loading…
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="grid min-h-screen place-items-center bg-paper p-6 text-center text-sm">{error instanceof Error ? error.message : String(error)}</div>
  ),
  component: Gate,
});

function Gate() {
  const { data: business } = useSuspenseQuery(businessQuery);
  if (!business) {
    return (
      <div className="grid min-h-screen place-items-center bg-paper p-6">
        <div className="max-w-sm rounded-2xl bg-card p-6 text-center ring-1 ring-line">
          <h1 className="font-display text-xl font-black">No business access</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This account isn't linked to a business. Ask the owner to add you.
          </p>
          <button
            onClick={() => supabase.auth.signOut()}
            className="mt-4 rounded-full bg-ink px-4 py-2 font-display text-xs font-bold text-paper"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }
  return <Outlet />;
}
