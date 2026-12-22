"use client";
import { useState } from "react";
import { useMe } from "../me";
import { call } from "../play/store";
import { Segmented } from "../ui";

export const field = "mt-1 block w-full rounded-xl border border-line bg-night px-4 py-3 text-[16px] text-ink";
const main = "rounded-full bg-gradient-to-r from-blue to-violet px-7 py-3 text-lg font-extrabold text-[#050817] disabled:opacity-60";
export function AccountForm() {
  const { me, refresh } = useMe();
  const [kind, setKind] = useState<"signup" | "signin" | "reset">("signup");
  const [f, setF] = useState({ name: "", email: "", password: "", age: false });
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [sent, setSent] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { const r = await call<{ confirm?: boolean }>("/api/auth", { action: kind, ...f }); if (r.confirm || kind === "reset") setSent(true); else await refresh(); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  const to = (k: typeof kind) => { setKind(k); setError(null); setSent(false); };
  if (sent) return <div className="max-w-lg rounded-3xl border border-line bg-panel p-6"><p className="text-xl font-extrabold">Check your email</p><p className="mt-1 text-soft">{kind === "reset" ? `If ${f.email} has an account, a link to set a new password is on its way. Open it in this browser.` : `Open the link we sent to ${f.email}, then come back and sign in.`}</p><button type="button" className="link mt-3" onClick={() => to("signin")}>Sign in</button></div>;
  return (
    <form onSubmit={go} className="max-w-lg space-y-4 rounded-3xl border border-line bg-panel p-5 sm:p-6">
      {kind === "reset" ? <h2>Set a new password</h2> : <Segmented label="Account" value={kind} onChange={to} options={[{ value: "signup", label: "New account" }, { value: "signin", label: "Sign in" }]} />}
      {me.google && kind !== "reset" && <><a href="/api/auth/google" className="flex items-center justify-center gap-3 rounded-full bg-white px-6 py-3 text-lg font-bold text-[#1f1f1f] hover:bg-[#e8eaf2]"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden><path fill="#4285f4" d="M45 24.500c0-1.600-.1-2.700-.4-3.900H24v7.100h12c-.2 1.800-1.500 4.600-4.400 6.400l6.700 5.200C42.300 35.600 45 30.600 45 24.500z" /><path fill="#34a853" d="M24 46c5.800 0 10.700-1.900 14.300-5.200l-6.700-5.200c-1.900 1.300-4.300 2.100-7.600 2.100-5.700 0-10.500-3.800-12.200-9l-7 5.400C8.300 41.100 15.600 46 24 46z" /><path fill="#fbbc05" d="M11.800 28.700c-.5-1.400-.7-2.800-.7-4.300s.3-3 .7-4.300l-7-5.400C3.300 17.500 2.500 20.700 2.500 24.400s.9 6.700 2.300 9.700z" /><path fill="#ea4335" d="M24 10.700c4 0 6.800 1.700 8.300 3.200l6-5.900C34.700 4.600 29.800 2.800 24 2.800 15.600 2.800 8.300 7.700 4.800 14.700l7 5.400c1.700-5.200 6.500-9.400 12.200-9.400z" /></svg>Continue with Google</a>
        <p className="text-center text-[14px] text-dim">By continuing you confirm you are 13 or older. Or use your email:</p></>}
      {kind === "signup" && <label className="block text-[15px] text-soft">Player name, shown on leaderboards<input required minLength={3} maxLength={16} pattern="[A-Za-z0-9_]+" title="Letters, numbers and underscores" autoComplete="username" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={field} /></label>}
      <label className="block text-[15px] text-soft">Email<input required type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={field} /></label>
      {kind !== "reset" && <label className="block text-[15px] text-soft">Password{kind === "signup" && ", 8 characters or more"}<input required type="password" minLength={kind === "signup" ? 8 : 1} autoComplete={kind === "signup" ? "new-password" : "current-password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className={field} /></label>}
      {kind === "signup" && <label className="flex items-center gap-3 text-[16px]"><input type="checkbox" required checked={f.age} onChange={(e) => setF({ ...f, age: e.target.checked })} className="h-5 w-5 accent-[#4b8bff]" />I am 13 or older</label>}
      {error && <p role="alert" className="font-semibold text-bad">{error}</p>}
      <div className="flex flex-wrap items-center gap-5"><button disabled={busy} className={main}>{busy ? "One moment…" : kind === "signup" ? "Make account" : kind === "signin" ? "Sign in" : "Send the link"}</button>{kind !== "signup" && <button type="button" className="link" onClick={() => to(kind === "reset" ? "signin" : "reset")}>{kind === "reset" ? "Back to sign in" : "Forgot your password?"}</button>}</div>
      {kind === "signup" && <p className="text-[14px] text-dim">Your email is only used to sign in. Game results already on this device stay here and cannot be added to an account, because scores have to be checked as they happen.</p>}
    </form>
  );
}
export const mainButton = main;
