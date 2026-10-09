// Server-only Lovable AI Gateway client (OpenAI Responses, streamed SSE).
// The API key never leaves the server. Every failure is classified, transient failures are retried
// a bounded number of times, and callers must fall back to verified templates on any AiError.
const URL = "https://ai.gateway.lovable.dev/v1/responses";
export const SIM_MODEL = "openai/gpt-6-astra";

export type AiFailureKind = "timeout" | "credits" | "rate_limited" | "provider" | "malformed" | "config" | "refused";

export class AiError extends Error {
  constructor(message: string, public status: number, public kind: AiFailureKind = classify(status), public attempts = 1) { super(message); }
}

export function classify(status: number): AiFailureKind {
  if (status === 402) return "credits";
  if (status === 429) return "rate_limited";
  if (status === 401 || status === 403) return "config";
  if (status === 408 || status === 504) return "timeout";
  return "provider";
}
/** Only transient failures are retried; credits/config/refusal/malformed are final immediately. */
export const isRetryable = (k: AiFailureKind) => k === "timeout" || k === "rate_limited" || k === "provider";

export type AiInput = { role: "user" | "assistant"; content: string }[];
/** Server-side test seams: `fetchImpl` replaces the network call (mocked failures), never set by clients. */
export type AiCallOpts = { fetchImpl?: typeof fetch; timeoutMs?: number; maxAttempts?: number; backoffMs?: number };

export async function callAi(opts: { instructions: string; input: AiInput; schema?: { name: string; schema: Record<string, unknown> } } & AiCallOpts): Promise<string> {
  const max = Math.max(1, Math.min(opts.maxAttempts ?? 2, 3));
  let last: AiError | null = null;
  for (let attempt = 1; attempt <= max; attempt++) {
    try { return await callOnce(opts); }
    catch (e) {
      last = e instanceof AiError ? e : new AiError((e as Error).message || "AI request failed", 502, "provider");
      last.attempts = attempt;
      if (!isRetryable(last.kind) || attempt === max) break;
      await new Promise((r) => setTimeout(r, (opts.backoffMs ?? 600) * attempt));
    }
  }
  console.error("[ai] final failure", last?.kind, last?.status, last?.message);
  throw last!;
}

async function callOnce(opts: { instructions: string; input: AiInput; schema?: { name: string; schema: Record<string, unknown> } } & AiCallOpts): Promise<string> {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key && !opts.fetchImpl) throw new AiError("AI is not configured", 401, "config");
  const f = opts.fetchImpl ?? fetch;
  const ctrl = new AbortController();
  const timeoutMs = opts.timeoutMs ?? 20000;
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await f(URL, {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", "Lovable-API-Key": key ?? "", "X-Lovable-AIG-SDK": "fetch" },
        body: JSON.stringify({
          model: SIM_MODEL, instructions: opts.instructions, input: opts.input, stream: true, store: false,
          reasoning: { effort: "low", summary: "auto" }, include: ["reasoning.encrypted_content"],
          ...(opts.schema ? { text: { format: { type: "json_schema", name: opts.schema.name, schema: opts.schema.schema, strict: true } } } : {}),
        }),
      });
    } catch (e) {
      if (ctrl.signal.aborted) throw new AiError(`AI request timed out after ${timeoutMs}ms`, 408, "timeout");
      throw new AiError(`AI provider unreachable: ${(e as Error).message}`, 503, "provider");
    }
    if (!res.ok || !res.body) {
      const body = await res.text().catch(() => "");
      let msg = `AI service error (${res.status})`;
      try { const j = JSON.parse(body); if (typeof j?.message === "string") msg = j.message; else if (typeof j?.error?.message === "string") msg = j.error.message; } catch { /* keep generic */ }
      throw new AiError(msg, res.status);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", text = "", refusal = "";
    const handleLine = (raw: string) => {
      const line = raw.trim();
      if (!line.startsWith("data:")) return;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") return;
      let ev: { type?: string; delta?: string; error?: { message?: string }; response?: { error?: { message?: string } } };
      try { ev = JSON.parse(data); } catch { return; }
      if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") text += ev.delta;
      else if (ev.type === "response.refusal.delta" && typeof ev.delta === "string") refusal += ev.delta;
      else if (ev.type === "response.failed" || ev.type === "error") throw new AiError(ev.error?.message ?? ev.response?.error?.message ?? "AI response failed", 502, "provider");
    };
    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try { chunk = await reader.read(); }
      catch (e) { if (ctrl.signal.aborted) throw new AiError(`AI response timed out after ${timeoutMs}ms`, 408, "timeout"); throw new AiError(`AI stream failed: ${(e as Error).message}`, 502, "provider"); }
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); handleLine(line); }
    }
    // Final fragment: the stream may end without a trailing newline.
    buf += dec.decode();
    for (const line of buf.split("\n")) handleLine(line);
    if (refusal && !text) throw new AiError("AI declined to respond", 200, "refused");
    if (!text.trim()) throw new AiError("AI returned an empty response", 502, "malformed");
    return text;
  } finally { clearTimeout(timer); }
}
