import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { SimBadge, StatusBadge, PageHeader } from "@/components/ops";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useBusiness } from "@/hooks/use-business";
import { conversationsQuery, fmtTime, timeAgo } from "@/lib/business-data";

export const Route = createFileRoute("/_authenticated/conversations")({
  head: () => ({
    meta: [
      { title: "Conversations — AI Business Command Center" },
      { name: "description", content: "Conversations between customers and the Demo Air HVAC AI receptionist." },
      { property: "og:title", content: "Conversations — AI Business Command Center" },
      { property: "og:description", content: "Conversations between customers and the Demo Air HVAC AI receptionist." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { c?: string } => (typeof s["c"] === "string" ? { c: s["c"] } : {}),
  component: ConversationsPage,
});

function ConversationsPage() {
  const business = useBusiness();
  const { data } = useSuspenseQuery(conversationsQuery(business.id));
  const conversations = data.map((c) => ({
    id: c.id, customer: c.customer_name, phone: c.customer_phone ?? "—", channel: c.channel,
    lastActive: timeAgo(c.last_active_at), summary: c.summary ?? "", outcome: c.outcome,
    messages: [...c.messages]
      .sort((a, b) => a.sent_at.localeCompare(b.sent_at))
      .map((m) => ({ from: m.sender === "ai" ? "ai" : "customer", text: m.body, time: fmtTime(m.sent_at, business.timezone) })),
  }));
  const { c: requested } = Route.useSearch();
  const [activeId, setActiveId] = useState(conversations.find((c) => c.id === requested)?.id ?? conversations[0]?.id);
  const active = conversations.find((c) => c.id === activeId);

  return (
    <AppShell>
      <PageHeader eyebrow={<>Inbox</>} title={<>Conversations</>} description={<>Customer threads handled by the AI receptionist</>} />

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[320px_minmax(0,1fr)]">
        {/* Thread list */}
        <div className="space-y-2">
          {conversations.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveId(c.id)}
              className={`w-full rounded-lg p-4 text-left ring-1 transition-colors duration-200 ${
                c.id === activeId ? "bg-brand-soft ring-brand/40" : "bg-card ring-line hover:bg-paper"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-display text-sm font-bold">{c.customer}</p>
                <span className={`shrink-0 font-mono text-[11px] ${c.id === activeId ? "text-muted-foreground" : "text-muted-foreground"}`}>
                  {c.lastActive}
                </span>
              </div>
              <p className={`mt-1 truncate text-xs ${c.id === activeId ? "text-muted-foreground" : "text-muted-foreground"}`}>
                {c.summary}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <StatusBadge status={c.outcome} />
                <span className={`font-mono text-[11px] uppercase tracking-wide ${c.id === activeId ? "text-muted-foreground" : "text-muted-foreground"}`}>
                  {c.channel}
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* Active thread */}
        {active ? (
        <div className="overflow-hidden rounded-lg bg-card border border-line">
          <div className="flex items-center justify-between border-b border-line bg-paper/60 px-4 py-3">
            <div>
              <p className="font-display text-sm font-bold">{active.customer}</p>
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">{active.phone} · {active.channel === "AI simulator" ? <SimBadge /> : active.channel}</p>
            </div>
            <StatusBadge status={active.outcome} />
          </div>
          <div className="space-y-3 p-4">
            {active.messages.map((m, i) => (
              <div key={i} className={`flex ${m.from === "ai" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.from === "ai"
                      ? "rounded-br-sm bg-ink text-paper"
                      : "rounded-bl-sm bg-paper border border-line"
                  }`}
                >
                  <p>{m.text}</p>
                  <p className={`mt-1 font-mono text-[11px] ${m.from === "ai" ? "text-muted-foreground" : "text-muted-foreground"}`}>
                    {m.from === "ai" ? "AI receptionist" : active.customer} · {m.time}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
        ) : (
          <p className="text-sm text-muted-foreground">No conversations yet.</p>
        )}
      </div>
    </AppShell>
  );
}
