import type { ReactNode } from "react";
import type { LeadStatus, Urgency } from "@/lib/demo-data";

// Priority: shape + text label + colour, so status is never conveyed by colour alone.
const urgencyStyles: Record<Urgency, { cls: string; icon: string }> = {
  Urgent: { cls: "bg-tomato text-primary-foreground", icon: "▲" },
  High: { cls: "bg-brand-soft text-brand-deep ring-1 ring-brand/25", icon: "▲" },
  Normal: { cls: "bg-surface text-ink/75 ring-1 ring-line", icon: "●" },
  Low: { cls: "bg-card text-muted-foreground ring-1 ring-line", icon: "○" },
};

type Tone = "blue" | "amber" | "green" | "red" | "gray";
const toneCls: Record<Tone, string> = {
  blue: "bg-cobalt/8 text-cobalt ring-cobalt/20",
  amber: "bg-amber/10 text-amber ring-amber/25",
  green: "bg-emerald/10 text-emerald ring-emerald/25",
  red: "bg-tomato-soft text-tomato ring-tomato/25",
  gray: "bg-surface text-muted-foreground ring-line",
};
const dotCls: Record<Tone, string> = { blue: "bg-cobalt", amber: "bg-amber", green: "bg-emerald", red: "bg-tomato", gray: "bg-muted-foreground" };

const statusTone: Record<LeadStatus | string, Tone> = {
  New: "blue", Review: "amber", Qualified: "green", Booked: "green", Escalated: "red", Closed: "gray",
  Confirmed: "green", Pending: "amber", Completed: "gray", Cancelled: "gray",
  Open: "red", "In progress": "amber", "In Review": "amber", "In Progress": "amber", Resolved: "green",
  Available: "green",
};

export function UrgencyBadge({ urgency }: { urgency: Urgency }) {
  const u = urgencyStyles[urgency];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${u.cls}`}>
      <span aria-hidden className="text-[8px] leading-none">{u.icon}</span>
      {urgency}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone = statusTone[status] ?? "gray";
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${toneCls[tone]}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${dotCls[tone]}`} />
      {status}
    </span>
  );
}

export function EmergencyBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded bg-tomato px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary-foreground">
      <span aria-hidden>⚠</span> Emergency
    </span>
  );
}

export function SimBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded bg-surface px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground border border-dashed border-line">
      Simulation
    </span>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{children}</p>;
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 grid grid-cols-[minmax(0,1fr)] gap-4 md:mb-8 md:flex md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-brand">{eyebrow}</p>}
        <h1 className="font-display text-2xl font-semibold tracking-tight md:text-[28px]">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 md:shrink-0">{actions}</div>}
    </header>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-lg border border-line bg-card p-5 shadow-card ${className}`}>{children}</div>;
}

export const btnPrimary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-brand px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-brand-deep disabled:opacity-50";
export const btnSecondary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-line bg-card px-4 text-sm font-semibold text-ink transition-colors hover:bg-paper disabled:opacity-50";
export const btnDark =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-ink px-4 text-sm font-semibold text-paper transition-colors hover:bg-ink/85 disabled:opacity-50";
