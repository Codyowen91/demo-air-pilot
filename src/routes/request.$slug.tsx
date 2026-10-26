import { createFileRoute, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { getInquiryForm, submitInquiry, type InquiryResult } from "@/lib/inquiry.functions";
import { inquirySchema } from "@/lib/inquiry/schema";

export const Route = createFileRoute("/request/$slug")({
  loader: async ({ params }) => {
    const f = await getInquiryForm({ data: { slug: params.slug } });
    if (!f) throw notFound();
    return f;
  },
  head: ({ loaderData }) => {
    const t = `Request service — ${loaderData?.name ?? "Service request"}`;
    const d = `Send a service request to ${loaderData?.name ?? "this business"}. Someone will review it and contact you.`;
    return { meta: [
      { title: t }, { name: "description", content: d },
      { property: "og:title", content: t }, { property: "og:description", content: d },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    ] };
  },
  notFoundComponent: () => <div className="grid min-h-screen place-items-center bg-paper p-6 text-ink">This request page doesn't exist.</div>,
  component: RequestPage,
});

const input = "mt-1 w-full rounded-md bg-paper px-3 py-2.5 text-sm border border-line outline-none focus:ring-2 focus:ring-brand";
const lbl = "font-mono text-[11px] uppercase tracking-wider text-muted-foreground";

function RequestPage() {
  const { slug } = Route.useParams();
  const biz = Route.useLoaderData();
  const submit = useServerFn(submitInquiry);
  const started = useRef(0);
  const [submissionId, setSubmissionId] = useState("");
  useEffect(() => { started.current = Date.now(); setSubmissionId(crypto.randomUUID()); }, []);
  const [f, setF] = useState({ name: "", contactMethod: "phone" as "phone" | "email", contact: "", service: "", zip: "", address: "", description: "", website: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<InquiryResult | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const payload = { ...f, slug, submissionId, elapsedMs: Date.now() - started.current };
    const p = inquirySchema.safeParse(payload);
    if (!p.success) {
      const m: Record<string, string> = {};
      for (const i of p.error.issues) m[String(i.path[0])] ??= i.message;
      setErrs(m); return;
    }
    setErrs({}); setBusy(true);
    try {
      const r = await submit({ data: payload });
      setResult(r);
      if (!r.ok && r.fieldErrors) setErrs(r.fieldErrors);
    } catch { setResult({ ok: false, error: "We couldn't send your request right now. Please call the business directly." }); }
    finally { setBusy(false); }
  }

  const err = (k: string) => errs[k] ? <p className="mt-1 text-xs text-tomato">{errs[k]}</p> : null;

  return (
    <main className="min-h-screen bg-paper px-4 py-10 font-body text-ink antialiased">
      <div className="mx-auto w-full max-w-lg">
        <p className={lbl}>Service request</p>
        <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight">{biz.name}</h1>
        <p className="mt-2 rounded-md border border-line bg-card p-3 text-sm">
          If you smell gas or think there may be carbon monoxide, leave the building now and call 911 or your gas company. Don't wait for a reply here.
        </p>

        {result?.ok ? (
          <div className="mt-5 rounded-lg border border-line bg-card p-6" role="status">
            <h2 className="font-display text-lg font-semibold">Request received</h2>
            <p className="mt-2 text-sm">Your reference is <span className="font-mono font-semibold">{result.refCode}</span>.</p>
            <p className="mt-2 text-sm text-muted-foreground">
              This is not a booked appointment. {biz.name} will review your request and contact you to confirm details.
              {!result.inArea && " Your ZIP code may be outside the usual service area; the business will let you know."}
            </p>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4 rounded-lg border border-line bg-card p-6">
            <label className="block"><span className={lbl}>Your name</span><input className={input} maxLength={80} value={f.name} onChange={set("name")} autoComplete="name" />{err("name")}</label>
            <div>
              <span className={lbl}>How should we reach you?</span>
              <div className="mt-1 flex gap-2">
                <select className={`${input} mt-0 w-32`} value={f.contactMethod} onChange={set("contactMethod")} aria-label="Contact method">
                  <option value="phone">Phone</option><option value="email">Email</option>
                </select>
                <input className={`${input} mt-0`} maxLength={254} value={f.contact} onChange={set("contact")} aria-label={f.contactMethod === "phone" ? "Phone number" : "Email address"} type={f.contactMethod === "phone" ? "tel" : "email"} autoComplete={f.contactMethod === "phone" ? "tel" : "email"} />
              </div>
              {err("contact")}
            </div>
            <label className="block"><span className={lbl}>Service needed</span>
              <select className={input} value={f.service} onChange={set("service")}>
                <option value="">Choose a service</option>
                {biz.services.map((s) => <option key={s} value={s}>{s}</option>)}
                <option value="Other">Other</option>
              </select>{err("service")}
            </label>
            <label className="block"><span className={lbl}>Service address</span><input className={input} maxLength={200} value={f.address} onChange={set("address")} autoComplete="street-address" />{err("address")}</label>
            <label className="block"><span className={lbl}>ZIP code</span><input className={input} inputMode="numeric" maxLength={5} value={f.zip} onChange={set("zip")} autoComplete="postal-code" />{err("zip")}</label>
            <label className="block"><span className={lbl}>What's going on? (optional)</span><textarea className={input} rows={4} maxLength={1000} value={f.description} onChange={set("description")} />{err("description")}</label>
            {/* Hidden from people; bots that fill it are rejected. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label></div>
            {result && !result.ok && <p className="text-sm text-tomato" role="alert">{result.error}</p>}
            <button type="submit" disabled={busy || !submissionId} className="w-full rounded-md bg-brand px-4 py-2.5 font-display text-sm font-bold text-primary-foreground hover:bg-brand-deep disabled:opacity-60">
              {busy ? "Sending…" : "Send request"}
            </button>
            <p className="text-xs text-muted-foreground">Sending this form does not book an appointment.</p>
          </form>
        )}
      </div>
    </main>
  );
}
