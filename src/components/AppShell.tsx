import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useBusiness } from "@/hooks/use-business";
import {
  Bot,
  CalendarDays,
  FlaskConical,
  LogOut,
  LayoutGrid,
  MessageSquare,
  Settings,
  ShieldAlert,
  Users,
  Zap,
} from "lucide-react";
import type { ReactNode } from "react";

const navItems = [
  { to: "/", label: "Dashboard", short: "Home", icon: LayoutGrid, exact: true },
  { to: "/leads", label: "Leads", short: "Leads", icon: Users },
  { to: "/conversations", label: "Conversations", short: "Chats", icon: MessageSquare },
  { to: "/appointments", label: "Appointments", short: "Appts", icon: CalendarDays },
  { to: "/escalations", label: "Escalations", short: "Alerts", icon: ShieldAlert },
  { to: "/settings", label: "Settings", short: "Settings", icon: Settings },
] as const;

const toolItems = [
  { to: "/simulator", label: "AI simulator", icon: Bot },
  { to: "/rules-tests", label: "Rules & tests", icon: FlaskConical },
] as const;

export function AppShell({ children }: { children?: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const business = useBusiness();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  const isActive = (to: string, exact?: boolean) => (exact ? pathname === to : pathname.startsWith(to));

  return (
    <div className="min-h-screen bg-paper font-body text-ink antialiased">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-card md:flex">
        <div className="flex items-center gap-3 px-6 py-6">
          <div className="grid size-8 shrink-0 place-items-center rounded-sm bg-brand text-primary-foreground">
            <Zap className="size-5" strokeWidth={2.5} />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate font-display text-[17px] font-semibold tracking-tight">{business.name}</p>
            <p className="text-[11px] text-muted-foreground">AI Command Center</p>
          </div>
        </div>
        <nav className="mt-2 flex-1 space-y-1 px-4" aria-label="Main">
          {navItems.map((item) => {
            const active = isActive(item.to, "exact" in item && item.exact);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  active ? "bg-paper text-brand ring-1 ring-line" : "text-ink/70 hover:bg-paper hover:text-ink"
                }`}
              >
                <item.icon className="size-5" strokeWidth={2} />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <p className="px-3 pb-1 pt-6 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Tools</p>
          {toolItems.map((item) => {
            const active = isActive(item.to);
            return (
              <Link key={item.to} to={item.to} aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  active ? "bg-paper text-brand ring-1 ring-line" : "text-ink/70 hover:bg-paper hover:text-ink"
                }`}>
                <item.icon className="size-5" strokeWidth={2} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line p-4">
          <div className="flex items-center gap-3 px-2">
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-surface font-display text-xs font-semibold">
              {business.name.slice(0, 1)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">Owner</p>
              <p className="truncate text-xs text-muted-foreground">Prototype · no live calls or SMS</p>
            </div>
            <button onClick={signOut} aria-label="Sign out" title="Sign out"
              className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-paper hover:text-ink">
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-30 border-b border-line bg-card md:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid size-8 shrink-0 place-items-center rounded-sm bg-brand text-primary-foreground">
              <Zap className="size-5" strokeWidth={2.5} />
            </div>
            <p className="truncate font-display text-base font-semibold tracking-tight">{business.name}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Link to="/simulator" aria-label="AI simulator" className={`grid size-11 place-items-center rounded-md ${isActive("/simulator") ? "text-brand" : "text-muted-foreground"}`}>
              <Bot className="size-5" />
            </Link>
            <button onClick={signOut} aria-label="Sign out" className="grid size-11 place-items-center rounded-md text-muted-foreground">
              <LogOut className="size-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <div className="md:pl-64">
        <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-5 md:px-10 md:pb-16 md:pt-9">
          {children ?? <Outlet />}
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card md:hidden" aria-label="Main">
        <div className="flex items-stretch justify-between px-1 pb-[env(safe-area-inset-bottom)]">
          {navItems.map((item) => {
            const active = isActive(item.to, "exact" in item && item.exact);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 ${active ? "text-brand" : "text-muted-foreground"}`}
              >
                {active && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-brand" />}
                <item.icon className="size-5" strokeWidth={2} />
                <span className={`text-[11px] ${active ? "font-bold" : "font-medium"}`}>{item.short}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
