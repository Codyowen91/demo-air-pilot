import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { draftStaffReply } from "@/lib/staff-draft.functions";
import { emailStaffAlert } from "@/lib/staff-alert.functions";
import { Fragment, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { btnDark, btnPrimary, Card, EmergencyBadge, SectionLabel, SimBadge, StatusBadge, UrgencyBadge } from "@/components/ops";
import { supabase } from "@/integrations/supabase/client";
import { useBusiness } from "@/hooks/use-business";
import { asUrgency, escalationQuery, fmtDate, fmtTime } from "@/lib/business-data";

export const Route = createFileRoute("/_authenticated/escalations_/$id")({
  head: () => ({
    meta: [
      { title: "Review escalation — AI Business Command Center" },
      { name: "description", content: "Review why the Demo Air HVAC AI receptionist asked for a human, read the conversation, and resolve it." },
      { property: "og:title", content: "Review escalation — AI Business Command Center" },
      { property: "og:description", content: "Review why the Demo Air HVAC AI receptionist asked for a human, read the conversation, and resolve it." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReviewPage,
});

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v));

function ReviewPage() {
  const { id } = Route.useParams();
  const business = useBusiness();
  const tz = business.timezone;
  const qc = useQueryClient();
  const { data: e } = useSuspenseQuery(escalationQuery(id));
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const isFollowUp = e?.kind === "staff_follow_up";
  const p = isFollowUp ? "followup" : "escalation";
  const work = isFollowUp ? "In Progress" : "In Review";

  const { data: msgs } = useQuery({
    queryKey: ["conversation-messages", e?.conversation_id],
    enabled: !!e?.conversation_id,
    queryFn: async () => (await supabase.from("messages").select("id, sender, body, sent_at").eq("conversation_id", e!.conversation_id!).order("sent_at")).data ?? [],
  });
  const { data: lead } = useQuery({
    queryKey: ["lead", e?.lead_id],
    enabled: !!e?.lead_id,
    queryFn: async () => (await supabase.from("leads").select("ref_code, customer_name, service_requested, zip, urgency, status").eq("id", e!.lead_id!).maybeSingle()).data,
  });

  // Audit: record that a staff member opened this record (once per visit).
  const logged = useRef(false);
  useEffect(() => {
    if (!e || logged.current) return;
    logged.current = true;
    void (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      await supabase.from("audit_log").insert({ business_id: e.business_id, actor_user_id: u.user.id, action: `${p}_opened`, entity_type: p, entity_id: e.id });
    })();
  }, [e, p]);

  const setStatus = useMutation({
    mutationFn: async (status: string) => {
      const patch = status === "Resolved" ? { status, resolution_note: note.trim() } : { status };
      const { error } = await supabase.from("escalations").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { setErr(""); setNote(""); qc.invalidateQueries({ queryKey: ["escalations"] }); qc.invalidateQueries({ queryKey: ["escalation", id] }); },
    onError: (x) => setErr((x as Error).message),
  });

  if (!e) {
    return <AppShell><p className="text-sm text-muted-foreground">This record doesn't exist or you don't have access.</p>
      <Link to="/escalations" className="mt-3 inline-block font-display text-sm font-bold text-brand">← Back to escalations</Link></AppShell>;
  }
  const decision = (e.decision ?? {}) as Record<string, Record<string, unknown> | unknown>;
  const collected = (e.collected ?? {}) as Record<string, unknown>;
  const emer = decision["emergency"] as { emergency?: boolean; rule?: string; reason?: string } | undefined;
  const escd = decision["escalation"] as { priority?: string; reason?: string } | undefined;
  const canResolve = note.trim().length >= 5;

  return (
    <AppShell>
      <Link to="/escalations" className="inline-flex min-h-11 items-center font-display text-sm font-bold text-brand">← Back to escalations</Link>
      {e.is_emergency && (
        <div className="mt-2 rounded-lg border border-tomato/40 border-l-4 border-l-tomato bg-tomato-soft p-4 text-ink" role="alert">
          <p className="text-xs font-bold uppercase tracking-wider text-tomato">⚠ Emergency</p>
          <p className="mt-1 font-display text-lg font-semibold leading-tight">{e.reason}</p>
          <p className="mt-1 text-xs text-ink/75">Raised by the rules engine. Resolving the staff task does not change this decision.</p>
        </div>
      )}
      <div className="mt-3">
        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-brand">{isFollowUp ? "Staff follow-up" : "Escalation"} · {e.ref_code}</p>
        <h1 className="mt-1 break-words font-display text-[26px] font-semibold leading-[1] tracking-tight md:text-3xl">{e.customer_name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <UrgencyBadge urgency={asUrgency(e.urgency)} />
          <StatusBadge status={e.status} />
          {e.is_emergency && <EmergencyBadge />}{e.is_simulation ? <SimBadge /> : <span className="text-xs text-muted-foreground">Demo record</span>}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        <Card>
          <SectionLabel>Why this happened</SectionLabel>
          <p className="break-words font-display text-sm font-bold">{e.reason}</p>
          {e.detail && <p className="mt-1 break-words text-sm text-muted-foreground">{e.detail}</p>}
          <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Raised</dt><dd>{fmtDate(e.raised_at, tz)} · {fmtTime(e.raised_at, tz)}</dd>
            <dt className="text-muted-foreground">Phone</dt><dd className="break-words">{show(e.phone)}</dd>
            <dt className="text-muted-foreground">Emergency</dt><dd>{show(e.is_emergency)}</dd>
          </dl>
          {e.trigger_message && (
            <div className="mt-3">
              <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">Original customer message</p>
              <p className="mt-1 break-words rounded-md bg-paper p-3 text-sm border border-line">"{e.trigger_message}"</p>
            </div>
          )}
        </Card>

        <Card>
          <SectionLabel>Rules engine decision (read-only)</SectionLabel>
          {Object.keys(decision).length === 0 ? <p className="text-sm text-muted-foreground">No decision was recorded for this older demo record.</p> : (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
              {emer && <><dt className="text-muted-foreground">Emergency</dt><dd className="break-words">{show(emer.emergency)}{emer.rule ? ` — ${emer.rule}` : ""}</dd></>}
              {escd && <><dt className="text-muted-foreground">Priority</dt><dd>{show(escd.priority)}</dd>
                <dt className="text-muted-foreground">Reason</dt><dd className="break-words">{show(escd.reason)}</dd></>}
              {"aiStatus" in decision && <><dt className="text-muted-foreground">AI status</dt><dd className="break-words">{show(decision["aiStatus"])}{decision["aiError"] ? ` — ${String(decision["aiError"])}` : ""}</dd></>}
              {"decidedAt" in decision && <><dt className="text-muted-foreground">Decided</dt><dd>{fmtDate(String(decision["decidedAt"]), tz)} · {fmtTime(String(decision["decidedAt"]), tz)}</dd></>}
            </dl>
          )}
          <SectionLabel><span className="mt-4 block">What the AI collected</span></SectionLabel>
          {Object.keys(collected).length === 0 ? <p className="text-sm text-muted-foreground">Nothing recorded.</p> : (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
              {[["Name", collected["name"]], ["Phone", collected["phone"]], ["ZIP", collected["zip"]], ["Problem", collected["problem"]], ["Service", collected["service"]],
                ["Indoor temp", collected["indoorTemp"]], ["Outdoor temp", collected["outdoorTemp"]], ["Customer urgency", collected["customerUrgency"]], ["Address given", collected["addressProvided"]]]
                .map(([k, v]) => <Fragment key={String(k)}><dt className="text-muted-foreground">{String(k)}</dt><dd className="break-words">{show(v)}</dd></Fragment>)}
            </dl>
          )}
        </Card>

        <Card>
          <SectionLabel>Related lead</SectionLabel>
          {lead ? (
            <p className="break-words text-sm"><span className="font-bold">{lead.customer_name}</span> · {lead.ref_code} · {lead.service_requested} · ZIP {show(lead.zip)} · <StatusBadge status={lead.status} /></p>
          ) : <p className="text-sm text-muted-foreground">No lead linked.</p>}
          <Link to="/leads" className="mt-2 inline-flex min-h-11 items-center font-display text-sm font-bold text-brand">Open leads →</Link>
        </Card>

        <Card>
          <SectionLabel>Staff workflow</SectionLabel>
          {e.status === "Resolved" ? (
            <div className="text-sm">
              <p className="font-bold text-emerald">Resolved {e.resolved_at ? `${fmtDate(e.resolved_at, tz)} · ${fmtTime(e.resolved_at, tz)}` : ""}</p>
              <p className="mt-1 break-words rounded-md bg-paper p-3 border border-line">{show(e.resolution_note)}</p>
              <p className="mt-2 text-xs text-muted-foreground">Resolved records stay in history and can't be reopened.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {e.status === "New" && (
                <button disabled={setStatus.isPending} onClick={() => setStatus.mutate(work)}
                  className="min-h-11 w-full rounded-md bg-brand px-4 font-display text-sm font-bold text-primary-foreground hover:bg-brand-deep disabled:opacity-50">
                  Mark {work}
                </button>
              )}
              {e.status === work && (
                <>
                  <label className="block text-sm font-bold" htmlFor="note">Resolution note (required)</label>
                  <textarea id="note" value={note} onChange={(x) => setNote(x.target.value)} maxLength={1000} rows={3}
                    placeholder="What was done? e.g. Called the customer and dispatched a technician."
                    className="w-full rounded-md bg-paper p-3 text-sm border border-line outline-none focus:ring-2 focus:ring-brand" />
                  <button disabled={setStatus.isPending || !canResolve} onClick={() => setStatus.mutate("Resolved")}
                    className="min-h-11 w-full rounded-md bg-ink px-4 font-display text-sm font-bold text-paper disabled:opacity-50">
                    Resolve
                  </button>
                  {!canResolve && <p className="text-xs text-muted-foreground">Write at least 5 characters to resolve.</p>}
                </>
              )}
              {err && <p className="text-sm text-tomato">{err}</p>}
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionLabel>Conversation (read-only)</SectionLabel>
          {e.conversation_id && (
            <Link to="/conversations" search={{ c: e.conversation_id }} className="inline-flex min-h-11 items-center font-display text-sm font-bold text-brand">Open full conversation →</Link>
          )}
        </div>
        {!e.conversation_id ? <p className="text-sm text-muted-foreground">No conversation linked.</p> : (
          <div className="space-y-3">
            {(msgs ?? []).map((m) => (
              <div key={m.id} className={`flex ${m.sender === "ai" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] break-words rounded-lg px-3.5 py-2.5 text-sm ${m.sender === "ai" ? "rounded-br-sm bg-ink text-paper" : "rounded-bl-sm bg-paper border border-line"}`}>
                  <p>{m.body}</p>
                  <p className={`mt-1 font-mono text-[11px] ${m.sender === "ai" ? "text-paper/50" : "text-muted-foreground"}`}>{m.sender === "ai" ? "AI receptionist" : "Customer"} · {fmtTime(m.sent_at, tz)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      {!e.is_simulation && <AlertCard id={e.id} />}
      {e.conversation_id && <DraftCard id={e.id} />}
    </AppShell>
  );
}

function DraftCard({ id }: { id: string }) {
  const draft = useServerFn(draftStaffReply);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true); setMsg("");
    try {
      const r = await draft({ data: { escalationId: id } });
      if (r.ok) setText(r.draft); else setMsg(r.error);
    } catch { setMsg("The draft could not be created. Please write the reply yourself."); }
    setBusy(false);
  }
  return (
    <Card className="mt-4">
      <SectionLabel>AI reply draft (for staff)</SectionLabel>
      <p className="mb-3 text-xs text-muted-foreground">A suggestion only. It is never sent and changes nothing. Check every detail before using it.</p>
      <button type="button" onClick={go} disabled={busy} className={btnDark}>{busy ? "Drafting…" : text ? "Draft again" : "Draft a reply"}</button>
      {msg && <p className="mt-3 rounded-md bg-tomato/10 px-3 py-2 text-xs text-tomato">{msg}</p>}
      {text && (
        <div className="mt-3 space-y-2">
          <textarea value={text} onChange={(x) => setText(x.target.value)} rows={5} aria-label="Reply draft" className="w-full rounded-md border border-line bg-paper px-3 py-2 text-base md:text-sm" />
          <button type="button" onClick={() => void navigator.clipboard.writeText(text)} className={btnPrimary}>Copy draft</button>
        </div>
      )}
    </Card>
  );
}

function AlertCard({ id }: { id: string }) {
  const send = useServerFn(emailStaffAlert);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true); setMsg(null);
    try {
      const r = await send({ data: { escalationId: id } });
      setMsg(r.ok ? { ok: true, text: `Email accepted for delivery to ${r.to}.` } : { ok: false, text: r.error });
    } catch { setMsg({ ok: false, text: "The email could not be sent right now." }); }
    setBusy(false);
  }
  return (
    <Card className="mt-4">
      <SectionLabel>Staff email alert</SectionLabel>
      <p className="mb-3 text-xs text-muted-foreground">Emails this escalation to the business email in Settings. Sending again won't duplicate it.</p>
      <button type="button" onClick={go} disabled={busy} className={btnDark}>{busy ? "Sending…" : "Email staff"}</button>
      {msg && <p className={`mt-3 rounded-md px-3 py-2 text-xs ${msg.ok ? "bg-muted" : "bg-tomato/10 text-tomato"}`}>{msg.text}</p>}
    </Card>
  );
}
