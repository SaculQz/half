"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { progress } from "@/lib/play/progress";
import { etDay, INFO, parseRound } from "@/lib/play/rounds";
import { MODES, type Mode } from "@/lib/play/types";
import { ProOnly, ProTag, useMe } from "../me";
import { Section, Segmented } from "../ui";
import { BadgeArt, GameArt } from "./art";
import { Level } from "./hub";
import { call, useResults } from "./store";

const field = "mt-1 block w-full rounded-xl border border-line bg-night px-4 py-3 text-[16px] text-ink";
function AccountForm() {
  const { refresh } = useMe();
  const [kind, setKind] = useState<"signup" | "signin">("signup");
  const [f, setF] = useState({ name: "", email: "", password: "", age: false });
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [sent, setSent] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { const r = await call<{ confirm?: boolean }>("/api/auth", { action: kind, ...f }); if (r.confirm) setSent(true); else await refresh(); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  if (sent) return <div className="rounded-3xl border border-line bg-panel p-6"><p className="text-xl font-extrabold">Check your email</p><p className="mt-1 text-soft">Open the link we sent to {f.email}, then come back and sign in.</p><button type="button" className="link mt-3" onClick={() => { setSent(false); setKind("signin"); }}>Sign in</button></div>;
  return (
    <form onSubmit={go} className="max-w-lg space-y-4 rounded-3xl border border-line bg-panel p-5 sm:p-6">
      <Segmented label="Account" value={kind} onChange={(k) => { setKind(k); setError(null); }} options={[{ value: "signup", label: "New account" }, { value: "signin", label: "Sign in" }]} />
      {kind === "signup" && <label className="block text-[15px] text-soft">Player name, shown on leaderboards<input required minLength={3} maxLength={16} pattern="[A-Za-z0-9_]+" title="Letters, numbers and underscores" autoComplete="username" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={field} /></label>}
      <label className="block text-[15px] text-soft">Email<input required type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={field} /></label>
      <label className="block text-[15px] text-soft">Password{kind === "signup" && ", 8 characters or more"}<input required type="password" minLength={kind === "signup" ? 8 : 1} autoComplete={kind === "signup" ? "new-password" : "current-password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className={field} /></label>
      {kind === "signup" && <label className="flex items-center gap-3 text-[16px]"><input type="checkbox" required checked={f.age} onChange={(e) => setF({ ...f, age: e.target.checked })} className="h-5 w-5 accent-[#4b8bff]" />I am 13 or older</label>}
      {error && <p role="alert" className="font-semibold text-bad">{error}</p>}
      <button disabled={busy} className="rounded-full bg-gradient-to-r from-blue to-violet px-7 py-3 text-lg font-extrabold text-[#050817] disabled:opacity-60">{busy ? "One moment…" : kind === "signup" ? "Make account" : "Sign in"}</button>
      {kind === "signup" && <p className="text-[14px] text-dim">Your email is only used to sign in. Results already on this device stay here and cannot be added to an account, because scores have to be checked as they happen.</p>}
    </form>
  );
}

interface Friend { name: string; state: "friend" | "sent" | "asked" }
function Friends({ code }: { code: string }) {
  const [list, setList] = useState<Friend[] | null>(null), [add, setAdd] = useState(""), [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(() => call<Friend[]>("/api/friends").then(setList).catch((e) => setMsg(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  const act = async (b: object, done?: string) => { setMsg(null); try { const r = await call<{ result: string }>("/api/friends", b); setMsg(done ?? (r.result === "friend" ? "You are now friends." : "Request sent.")); setAdd(""); void load(); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-3xl border border-line bg-panel p-5"><p className="text-soft">Your friend code</p><p className="score mt-1 text-4xl select-all">{code}</p>
        <form className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (add.trim()) void act({ code: add.trim() }); }}><input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Friend's code" aria-label="Friend's code" maxLength={12} className="min-w-0 flex-1 rounded-xl border border-line bg-night px-4 py-3 text-[16px] uppercase placeholder:normal-case" /><button className="rounded-xl bg-blue px-5 font-extrabold text-[#050817]">Add</button></form>{msg && <p role="status" className="mt-3 font-semibold">{msg}</p>}</div>
      <div className="rounded-3xl border border-line bg-panel p-5">{!list ? <div className="skeleton h-24" /> : !list.length ? <p className="text-soft">No friends yet. Swap codes, and the leaderboards will show just the two of you.</p> : <ul className="space-y-2">{list.map((x) => <li key={x.name} className="flex items-center justify-between gap-3"><span className="text-lg font-bold">{x.name}</span>{x.state === "asked" ? <span className="flex gap-2"><button type="button" className="rounded-full bg-win px-4 py-1.5 font-bold" onClick={() => void act({ name: x.name, accept: true }, `You and ${x.name} are friends.`)}>Accept</button><button type="button" className="rounded-full bg-raised px-4 py-1.5 font-bold" onClick={() => void act({ name: x.name, accept: false }, "Request declined.")}>Decline</button></span> : <span className="flex items-center gap-3 text-[15px] text-dim">{x.state === "sent" && "Waiting for an answer"}<button type="button" className="link" onClick={() => void act({ name: x.name, accept: false }, `${x.name} removed.`)}>Remove</button></span>}</li>)}</ul>}</div>
    </div>
  );
}

export function Profile() {
  const { me, ready, refresh } = useMe();
  const { results, error, reload } = useResults();
  const [sure, setSure] = useState(false), [more, setMore] = useState(10), [msg, setMsg] = useState<string | null>(null);
  if (!ready || (!results && !error)) return <div className="space-y-4" role="status" aria-label="Loading"><div className="skeleton h-40 !rounded-3xl" /><div className="skeleton h-64 !rounded-3xl" /></div>;
  if (error) return <p className="rounded-2xl border border-line bg-panel p-5">{error} <button type="button" className="link" onClick={reload}>Try again</button></p>;
  const p = progress(results!, etDay()), all = results!;
  const act = async (action: string) => { try { await call("/api/auth", { action }); await refresh(); } catch (e) { setMsg((e as Error).message); } };
  const trend = [...all].filter((r) => r.mode !== "survival").reverse().slice(-40), days = new Map<number, number[]>();
  for (const r of all) if (r.day) { const d = new Date(`${r.day}T00:00:00Z`).getUTCDay(); days.set(d, [...(days.get(d) ?? []), r.score]); }
  const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
  return (
    <div className="space-y-12">
      <section className="rounded-3xl bg-[linear-gradient(120deg,#3b1378,#7d1650_60%,#a33a12)] p-5 sm:p-8"><h1>{me.user?.name ?? "Your progress"}</h1>{!me.user && <p className="mt-1 text-white/85">Kept on this device</p>}
        <div className="mt-5 flex"><Level {...p} /></div>
        <dl className="num mt-6 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">{([["Day streak", p.streak], ["Best streak", p.best], ["Dailies finished", p.dailies], ["Perfect dailies", p.perfects]] as const).map(([k, v]) => <div key={k} className="flex flex-col-reverse"><dt className="text-white/85">{k}</dt><dd className="score text-5xl">{v}</dd></div>)}</dl></section>
      {me.accounts && !me.user && <Section title="Play against everyone" note="A free account puts you on the leaderboards and keeps your progress on every device."><AccountForm /></Section>}
      <Section title="Badges" note={`${p.badges.filter((b) => b.earned).length} of ${p.badges.length} earned`}><ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{p.badges.map((b) => <li key={b.key} className={`flex flex-col items-center rounded-2xl border p-4 text-center ${b.earned ? "border-rule bg-raised" : "border-line bg-panel"}`}><BadgeArt id={b.key} earned={b.earned} /><p className={`mt-2 font-extrabold ${b.earned ? "" : "text-soft"}`}>{b.name}</p><p className="mt-0.5 flex-1 text-[14px] text-dim">{b.what}</p>{!b.earned && b.need > 1 && <div className="mt-3 w-full"><div className="h-1.5 rounded-full bg-night"><div className="h-full rounded-full bg-blue" style={{ width: `${(b.have / b.need) * 100}%` }} /></div><p className="num mt-1 text-[13px] text-dim">{b.have} of {b.need}</p></div>}</li>)}</ul></Section>
      <Section title="Personal bests"><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{([...MODES, "survival"] as Mode[]).map((m) => { const s = p.modes[m]; return <li key={m} className="flex items-center gap-4 rounded-2xl p-4" style={{ background: `linear-gradient(120deg, ${INFO[m].deep}, var(--color-panel))` }}><GameArt mode={m} className="h-14 w-20 shrink-0" /><div className="num min-w-0 flex-1"><p className="font-extrabold">{INFO[m].name}</p><p className="text-[15px] text-white/75">{s.played ? `${s.played} played, average ${s.average.toFixed(m === "survival" ? 1 : 0)}` : "Not played yet"}</p></div><span className="score text-4xl">{s.played ? s.best : "–"}</span></li>; })}</ul></Section>
      {me.user && <Section title="Friends"><Friends code={me.user.code} /></Section>}
      <Section title="Deeper numbers" note={<>How your scores are moving. <ProTag /></>}><ProOnly what="Advanced personal statistics">{trend.length < 3 ? <p className="rounded-2xl border border-line bg-panel p-5 text-soft">Finish three rounds to see your trend.</p> : <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-line bg-panel p-5"><p className="font-bold">Last {trend.length} scores</p><div className="mt-4 flex h-36 items-end gap-1" role="img" aria-label="Recent scores, oldest first">{trend.map((r, i) => <span key={i} title={`${INFO[r.mode].name}: ${r.score}`} className="flex-1 rounded-t" style={{ height: `${Math.max(3, r.score)}%`, background: INFO[r.mode].color }} />)}</div><p className="num mt-3 text-[15px] text-soft">Average {mean(trend.map((r) => r.score)).toFixed(0)}. Last ten: {mean(trend.slice(-10).map((r) => r.score)).toFixed(0)}.</p></div>
        <div className="rounded-3xl border border-line bg-panel p-5"><p className="font-bold">By day of the week</p><ul className="num mt-3 space-y-1.5">{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => { const x = days.get(i); return <li key={d} className="grid grid-cols-[6.500rem_1fr_2.500rem] items-center gap-3 text-[15px]"><span>{d}</span><span className="h-3 rounded-full bg-raised"><span className="block h-full rounded-full bg-gradient-to-r from-blue to-violet" style={{ width: `${x ? mean(x) : 0}%` }} /></span><span className="text-right font-bold">{x ? mean(x).toFixed(0) : "–"}</span></li>; })}</ul></div></div>}</ProOnly></Section>
      <Section title="Game history">{!all.length ? <p className="rounded-2xl border border-line bg-panel p-5 text-soft">Nothing here yet. <Link href="/play" className="link">Play your first daily</Link></p> : <><ul className="overflow-hidden rounded-2xl border border-line bg-panel">{all.slice(0, more).map((r) => <li key={`${r.mode}${r.round}`} className="border-t border-line first:border-0"><Link href={`/play/${r.mode}?r=${r.round}`} className="num flex items-center gap-4 px-4 py-2.5 hover:bg-raised"><GameArt mode={r.mode} className="h-9 w-14 shrink-0" /><span className="min-w-0 flex-1"><span className="block font-bold">{INFO[r.mode].name}</span><span className="text-[14px] text-dim">{new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: r.day ? "UTC" : undefined }).format(new Date(r.day ?? r.at))}{r.day ? "" : parseRound(r.round)?.day ? ", archive" : ", practice"}</span></span><span className="score text-2xl">{r.score}</span></Link></li>)}</ul>{all.length > more && <button type="button" onClick={() => setMore(more + 25)} className="mt-3 rounded-full bg-raised px-5 py-2.5 font-bold">Show more</button>}</>}</Section>
      {me.user && <Section title="Account"><div className="flex flex-wrap items-center gap-3"><button type="button" onClick={() => void act("signout")} className="rounded-full bg-raised px-5 py-2.5 font-bold hover:bg-line">Sign out</button>{sure ? <span className="flex flex-wrap items-center gap-3 rounded-2xl bg-loss/25 px-4 py-2.5"><span className="font-semibold">This deletes your account and every result for good.</span><button type="button" onClick={() => void act("delete")} className="rounded-full bg-loss px-4 py-2 font-bold">Delete it</button><button type="button" onClick={() => setSure(false)} className="font-bold">Keep it</button></span> : <button type="button" onClick={() => setSure(true)} className="px-3 py-2.5 font-semibold text-dim hover:text-ink">Delete account</button>}{msg && <p role="alert" className="text-bad">{msg}</p>}</div></Section>}
    </div>
  );
}
