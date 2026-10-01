// Server-only Lovable AI Gateway client (OpenAI Responses, streamed SSE).
// The API key never leaves the server.
const URL = "https://ai.gateway.lovable.dev/v1/responses";
export const SIM_MODEL = "openai/gpt-6-astra";

export class AiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export type AiInput = { role: "user" | "assistant"; content: string }[];

export async function callAi(opts: { instructions: string; input: AiInput; schema?: { name: string; schema: Record<string, unknown> } }): Promise<string> {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new AiError("AI is not configured", 401);
  const res = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "fetch" },
    body: JSON.stringify({
      model: SIM_MODEL,
      instructions: opts.instructions,
      input: opts.input,
      stream: true,
      store: false,
      reasoning: { effort: "low", summary: "auto" },
      include: ["reasoning.encrypted_content"],
      ...(opts.schema ? { text: { format: { type: "json_schema", name: opts.schema.name, schema: opts.schema.schema, strict: true } } } : {}),
    }),
  });
  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => "");
    console.error("[simulator] AI gateway error", res.status, body.slice(0, 300));
    let msg = `AI service error (${res.status})`;
    try { const j = JSON.parse(body); if (typeof j?.message === "string") msg = j.message; else if (typeof j?.error?.message === "string") msg = j.error.message; } catch { /* keep generic */ }
    throw new AiError(msg, res.status);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "", text = "", refusal = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      let ev: { type?: string; delta?: string; error?: { message?: string }; response?: { error?: { message?: string } } };
      try { ev = JSON.parse(data); } catch { continue; }
      if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") text += ev.delta;
      else if (ev.type === "response.refusal.delta" && typeof ev.delta === "string") refusal += ev.delta;
      else if (ev.type === "response.failed" || ev.type === "error") throw new AiError(ev.error?.message ?? ev.response?.error?.message ?? "AI response failed", 502);
    }
  }
  if (refusal && !text) throw new AiError("AI declined to respond", 200);
  if (!text.trim()) throw new AiError("AI returned an empty response", 502);
  return text;
}
