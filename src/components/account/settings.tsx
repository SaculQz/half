"use client";
import { useState } from "react";
import { useMe } from "../me";
import { call } from "../play/store";
import { Section } from "../ui";
import { AccountForm, field, mainButton } from "./sign-in";

function Edit({ label, action, name, type, hint, button, initial = "" }: { label: string; action: string; name: "name" | "password"; type: string; hint?: string; button: string; initial?: string }) {
  const { refresh } = useMe(), [v, setV] = useState(initial), [msg, setMsg] = useState<[boolean, string] | null>(null), [busy, setBusy] = useState(false);
  return (
    <form className="rounded-3xl border border-line bg-panel p-5" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setMsg(null); try { await call("/api/auth", { action, [name]: v }); setMsg([true, "Saved."]); if (name === "password") setV(""); await refresh(); } catch (x) { setMsg([false, (x as Error).message]); } finally { setBusy(false); } }}>
      <label className="block text-[15px] text-soft">{label}<input required type={type} value={v} minLength={name === "password" ? 8 : 3} maxLength={name === "password" ? 200 : 16} autoComplete={name === "password" ? "new-password" : "username"} onChange={(e) => setV(e.target.value)} className={field} /></label>{hint && <p className="mt-1 text-[14px] text-dim">{hint}</p>}
      <div className="mt-4 flex items-center gap-4"><button disabled={busy || v === initial} className="rounded-full bg-blue px-6 py-2.5 font-extrabold text-[#050817] disabled:opacity-50">{button}</button>{msg && <p role="status" className={`font-semibold ${msg[0] ? "text-good" : "text-bad"}`}>{msg[1]}</p>}</div>
    </form>
  );
}
export function Settings() {
  const { me, ready, refresh } = useMe(), [sure, setSure] = useState(false), [msg, setMsg] = useState<string | null>(null);
  if (!ready) return <div className="skeleton h-64 !rounded-3xl" role="status" aria-label="Loading" />;
  if (!me.accounts) return <p className="rounded-2xl border border-line bg-panel p-5 text-lg text-soft">Accounts are not open yet. Your favorites, saved items and game results are kept on this device, and nothing here needs a sign-in.</p>;
  if (!me.user) return <AccountForm />;
  const act = async (action: string) => { try { await call("/api/auth", { action }); await refresh(); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div className="space-y-10">
      <Section title="Your details"><div className="grid gap-4 md:grid-cols-2"><Edit key={me.user.name} label="Player name" action="rename" name="name" type="text" initial={me.user.name} hint="Shown on leaderboards. Letters, numbers and underscores." button="Save name" /><Edit label="New password" action="password" name="password" type="password" hint="8 characters or more." button="Save password" /></div></Section>
      <Section title="Account"><div className="flex flex-wrap items-center gap-3"><button type="button" onClick={() => void act("signout")} className="rounded-full bg-raised px-6 py-3 font-bold hover:bg-line">Sign out</button>{!sure ? <button type="button" onClick={() => setSure(true)} className="rounded-full px-6 py-3 font-bold text-bad ring-1 ring-line hover:bg-raised">Delete account</button> : <span className="flex flex-wrap items-center gap-3 rounded-2xl border border-bad/60 p-3"><span>This removes your scores, favorites, saved items and membership for good.</span><button type="button" onClick={() => void act("delete")} className="rounded-full bg-loss px-5 py-2 font-bold">Delete it all</button><button type="button" onClick={() => setSure(false)} className="link">Keep it</button></span>}</div>{msg && <p role="alert" className="mt-3 text-bad">{msg}</p>}</Section>
    </div>
  );
}
export { mainButton };
