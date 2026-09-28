import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import {
  CalendarDays,
  LayoutGrid,
  MessageSquare,
  Settings,
  ShieldAlert,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutGrid, exact: true },
  { to: "/leads", label: "Leads", icon: Users },
  { to: "/conversations", label: "Chats", icon: MessageSquare },
  { to: "/appointments", label: "Appts", icon: CalendarDays, badge: 3 },
  { to: "/escalations", label: "Alerts", icon: ShieldAlert },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell({ children }: { children?: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-screen bg-paper font-body text-ink antialiased">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col bg-ink text-paper md:flex">
        <div className="flex items-center gap-2.5 border-b border-sidebar-border px-5 py-4">
          <div className="grid size-9 place-items-center rounded-xl bg-brand font-display text-lg font-black leading-none text-white">
            D
          </div>
          <div className="leading-tight">
            <p className="font-display text-[15px] font-extrabold tracking-tight">
              Demo Air HVAC
            </p>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-paper/50">
              AI Command Center
            </p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const active =
              "exact" in item && item.exact
                ? pathname === item.to
                : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 font-display text-sm font-bold transition-colors duration-200 ${
                  active
                    ? "bg-brand text-white"
                    : "text-paper/60 hover:bg-sidebar-accent hover:text-paper"
                }`}
              >
                <item.icon className="size-4.5" strokeWidth={2} />
                <span className="flex-1">{item.label === "Chats" ? "Conversations" : item.label === "Appts" ? "Appointments" : item.label === "Alerts" ? "Escalations" : item.label}</span>
                {"badge" in item && item.badge ? (
                  <span className="grid size-5 place-items-center rounded-full bg-tomato text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border px-5 py-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-paper/40">
            Demo data only
          </p>
          <p className="mt-1 text-xs text-paper/60">
            Prototype — no live calls or SMS.
          </p>
        </div>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="grid size-9 place-items-center rounded-xl bg-brand font-display text-lg font-black leading-none text-white">
              D
            </div>
            <div className="leading-tight">
              <p className="font-display text-[15px] font-extrabold tracking-tight">
                Demo Air HVAC
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                AI Command Center
              </p>
            </div>
          </div>
          <div className="grid size-9 place-items-center rounded-full bg-ink font-display text-sm font-bold text-paper">
            J
          </div>
        </div>
      </header>

      {/* Main content */}
      <div className="md:pl-60">
        <main className="mx-auto w-full max-w-5xl px-4 pb-40 pt-4 md:px-8 md:pb-16 md:pt-8">
          {children ?? <Outlet />}
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 bg-ink text-paper md:hidden">
        <div className="flex items-stretch justify-between px-2 pb-[env(safe-area-inset-bottom)]">
          {navItems.map((item) => {
            const active =
              "exact" in item && item.exact
                ? pathname === item.to
                : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative flex flex-1 flex-col items-center gap-1 py-2.5 ${
                  active ? "text-brand" : "text-paper/50"
                }`}
              >
                {"badge" in item && item.badge ? (
                  <span className="absolute right-1/2 top-2 grid size-4 translate-x-2.5 place-items-center rounded-full bg-tomato text-[8px] font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
                <item.icon className="size-5" strokeWidth={2} />
                <span
                  className={`font-display text-[10px] ${active ? "font-bold" : "font-medium"}`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
