import type { LeadStatus, Urgency } from "@/lib/demo-data";

const urgencyStyles: Record<Urgency, string> = {
  Urgent: "bg-tomato/12 text-tomato",
  High: "bg-amber/12 text-amber",
  Normal: "bg-cobalt/12 text-cobalt",
  Low: "bg-muted text-muted-foreground",
};

const statusStyles: Record<LeadStatus | string, string> = {
  New: "bg-cobalt/12 text-cobalt",
  Review: "bg-amber/12 text-amber",
  Qualified: "bg-emerald/12 text-emerald",
  Booked: "bg-emerald/12 text-emerald",
  Escalated: "bg-tomato/12 text-tomato",
  Closed: "bg-muted text-muted-foreground",
  Confirmed: "bg-emerald/12 text-emerald",
  Pending: "bg-amber/12 text-amber",
  Completed: "bg-muted text-muted-foreground",
  Open: "bg-tomato/12 text-tomato",
  "In progress": "bg-amber/12 text-amber",
  Resolved: "bg-emerald/12 text-emerald",
  "In Review": "bg-amber/12 text-amber",
  "In Progress": "bg-amber/12 text-amber",
};

export function UrgencyBadge({ urgency }: { urgency: Urgency }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-wide ${urgencyStyles[urgency]}`}
    >
      {urgency}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${statusStyles[status] ?? "bg-muted text-muted-foreground"}`}
    >
      {status}
    </span>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
      {children}
    </p>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl bg-card p-4 ring-1 ring-line ${className}`}>
      {children}
    </div>
  );
}
