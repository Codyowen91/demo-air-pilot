import { Zap } from "lucide-react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Owner sign in — AI Business Command Center" },
      { name: "description", content: "Sign in to manage your AI receptionist, leads, and appointments." },
      { property: "og:title", content: "Owner sign in — AI Business Command Center" },
      { property: "og:description", content: "Sign in to manage your AI receptionist, leads, and appointments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "err" | "ok"; text: string } | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/", replace: true });
    });
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg({ tone: "err", text: error.message });
      else navigate({ to: "/", replace: true });
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) setMsg({ tone: "err", text: error.message });
      else if (data.session) navigate({ to: "/", replace: true });
      else setMsg({ tone: "ok", text: "Check your email to confirm your account, then sign in." });
    }
    setBusy(false);
  }

  const input =
    "mt-1 w-full rounded-md bg-paper px-3 py-2.5 text-sm border border-line outline-none transition-shadow duration-200 focus:ring-2 focus:ring-brand";

  return (
    <div className="grid min-h-screen place-items-center bg-paper px-4 font-body text-ink antialiased">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <div className="grid size-10 place-items-center rounded-sm bg-brand text-primary-foreground"><Zap className="size-6" strokeWidth={2.5} /></div>
          <div className="leading-tight">
            <p className="font-display text-base font-semibold tracking-tight">Demo Air HVAC</p>
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">AI Command Center</p>
          </div>
        </div>
        <form onSubmit={submit} className="rounded-lg bg-card p-6 border border-line">
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            {mode === "signin" ? "Owner sign in" : "Create owner account"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "signin" ? "Access your business dashboard." : "The first account becomes the business owner."}
          </p>
          <label className="mt-5 block">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Email</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
          </label>
          <label className="mt-3 block">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Password</span>
            <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          </label>
          {msg && (
            <p className={`mt-3 text-sm ${msg.tone === "err" ? "text-tomato" : "text-emerald"}`}>{msg.text}</p>
          )}
          <button
            disabled={busy}
            className="mt-5 w-full rounded-md bg-brand px-4 py-2.5 font-display text-sm font-bold text-primary-foreground transition-colors duration-200 hover:bg-brand-deep disabled:opacity-60"
          >
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </button>
          <button
            type="button"
            onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMsg(null); }}
            className="mt-3 w-full text-center text-xs text-muted-foreground hover:text-ink"
          >
            {mode === "signin" ? "No account yet? Create one" : "Already have an account? Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
