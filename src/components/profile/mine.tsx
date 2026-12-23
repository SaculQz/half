"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Team } from "@/lib/types";
import { progress } from "@/lib/play/progress";
import { etDay, INFO, parseRound } from "@/lib/play/rounds";
import { MODES, type Mode } from "@/lib/play/types";
import { Badges, Hero, Ranks, Scores, Stats, type Standing } from "./parts";
import { TeamCorner } from "./team";
import { ProOnly, ProTag, useMe } from "../me";
import { TeamLogo } from "../team-logo";
import { Section } from "../ui";
import { JoinCard } from "../auth/menu";
import { useTeams } from "../auth/look";
import { useFavorites } from "../favorites";
import { GameArt } from "../play/art";
import { Level } from "../play/hub";
import { call, useResults } from "../play/store";

interface Friend { name: string; state: "friend" | "sent" | "asked" }
function Friends({ code }: { code: string }) {
  const [list, setList] = useState<Friend[] | null>(null), [add, setAdd] = useState(""), [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(() => call<Friend[]>("/api/friends").then(setList).catch((e) => setMsg(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  const act = async (b: object, done?: string) => { setMsg(null); try { const r = await call<{ result: string }>("/api/friends", b); setMsg(done ?? (r.result === "friend" ? "You are now friends." : "Request sent.")); setAdd(""); void load(); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="min-w-0 rounded-3xl border border-line bg-panel p-5"><p className="text-soft">Your friend code</p><p className="score mt-1 text-4xl select-all">{code}</p>
        <form className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (add.trim()) void act({ code: add.trim() }); }}><input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Friend's code" aria-label="Friend's code" maxLength={12} className="min-w-0 flex-1 rounded-xl border border-line bg-night px-4 py-3 text-[16px] uppercase placeholder:normal-case" /><button className="rounded-xl bg-blue px-5 font-extrabold text-[#050817]">Add</button></form>{msg && <p role="status" className="mt-3 font-semibold">{msg}</p>}</div>
      <div className="rounded-3xl border border-line bg-panel p-5">{!list ? <div className="skeleton h-24" /> : !list.length ? <p className="text-soft">No friends yet. Swap codes, and the leaderboards will show just the two of you.</p> : <ul className="space-y-2">{list.map((x) => <li key={x.name} className="flex items-center justify-between gap-3"><span className="text-lg font-bold">{x.name}</span>{x.state === "asked" ? <span className="flex gap-2"><button type="button" className="rounded-full bg-win px-4 py-1.5 font-bold" onClick={() => void act({ name: x.name, accept: true }, `You and ${x.name} are friends.`)}>Accept</button><button type="button" className="rounded-full bg-raised px-4 py-1.5 font-bold" onClick={() => void act({ name: x.name, accept: false }, "Request declined.")}>Decline</button></span> : <span className="flex items-center gap-3 text-[15px] text-dim">{x.state === "sent" && "Waiting for an answer"}<button type="button" className="link" onClick={() => void act({ name: x.name, accept: false }, `${x.name} removed.`)}>Remove</button></span>}</li>)}</ul>}</div>
    </div>
  );
}

export function MyProfile() {
  const { me, ready } = useMe(), u = me.user, { results, kept, error, reload } = useResults(), { fav } = useFavorites();
  const [more, setMore] = useState(10), [ranks, setRanks] = useState<Standing | null>(null), [badRanks, setBadRanks] = useState(false);
  const teams = useTeams(Boolean(u?.team || fav?.teams.length)), mine = teams?.find((t) => t.id === u?.team) ?? null;
  useEffect(() => { if (u?.name && u.boards) call<Standing>("/api/profile").then(setRanks).catch(() => setBadRanks(true)); }, [u?.name, u?.boards]);
  const loaded = ready && Boolean(results);
  useEffect(() => { if (loaded && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, [loaded]);
  if (!ready || (!results && !error)) return <div className="space-y-4" role="status" aria-label="Loading"><div className="skeleton h-72 !rounded-3xl" /><div className="skeleton h-40 !rounded-3xl" /></div>;
  if (error) return <p className="rounded-2xl border border-line bg-panel p-5">{error} <button type="button" className="link" onClick={reload}>Try again</button></p>;
  const p = progress(results!, etDay(), kept), all = results!;
  const trend = [...all].filter((r) => r.mode !== "survival").reverse().slice(-40), days = new Map<number, number[]>();
  for (const r of all) if (r.day) { const d = new Date(`${r.day}T00:00:00Z`).getUTCDay(); days.set(d, [...(days.get(d) ?? []), r.score]); }
  const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
  return (
    <div className="space-y-12">
      <Hero who={u ? { shown: u.shown, name: u.name, avatar: u.avatar, photo: u.photo, banner: u.banner, pro: u.plan === "pro", since: u.since } : null} team={mine} action={u && <Link href="/account/settings#profile" className="inline-flex min-h-11 items-center rounded-full bg-white px-5 font-extrabold text-[#0a0d20] transition-transform active:scale-95">Edit Profile</Link>}
        note={u && (u.open ? <>Public at <Link href={`/u/${u.name}`} className="link">/u/{u.name}</Link></> : <>Private. Only you can see this page. <Link href="/account/settings#privacy" className="link">Change</Link></>)}><Level {...p} /></Hero>
      <JoinCard title="Keep all of this">A free account saves your streak, badges and scores, puts you on the leaderboards, and follows you to every device.</JoinCard>
      <Section title="By the numbers"><Stats {...p} /></Section>
      {mine && <TeamCorner team={mine as Team} />}
      <Section id="badges" title="Achievements" note={`${p.badges.filter((b) => b.earned).length} of ${p.badges.length} earned${u ? "" : ". Kept on this device"}`}><Badges list={p.badges} /></Section>
      <Section title="Personal high scores"><Scores of={(m) => p.modes[m]} /></Section>
      {u && <Section title="Leaderboard rankings" action={<Link href="/play/leaderboard" className="link font-semibold">Leaderboards</Link>}>{!u.boards ? <p className="rounded-2xl border border-line bg-panel p-5 text-soft">You are not on the leaderboards. <Link href="/account/settings#privacy" className="link">Join them in Settings</Link></p> : badRanks ? <p className="text-warn">Your rankings could not be loaded. Reload to try again.</p> : ranks ? <Ranks r={ranks} /> : <div className="skeleton h-28 !rounded-3xl" />}</Section>}
      <Section title="Saved favorites" action={<Link href="/account" className="link font-semibold">See all</Link>}>{!fav ? <div className="skeleton h-20" /> : !fav.teams.length && !fav.players.length ? <p className="rounded-2xl border border-line bg-panel p-5 text-soft">You are not following anyone yet. <Link href="/account" className="link">Pick your teams and players</Link></p>
        : <div className="flex flex-wrap items-center gap-2.5">{teams && fav.teams.map((id) => { const t = teams.find((x) => x.id === id); return t && <Link key={id} href={`/teams/${t.slug}`} className="flex min-h-12 items-center gap-2.5 rounded-full border border-line bg-panel py-1.5 pr-4 pl-2 font-bold hover:bg-raised"><TeamLogo team={t} size={32} />{t.name}</Link>; })}{fav.players.length > 0 && <Link href="/account" className="flex min-h-12 items-center rounded-full border border-line bg-panel px-4 font-bold hover:bg-raised">{fav.players.length} player{fav.players.length === 1 ? "" : "s"}</Link>}</div>}</Section>
      {u && <Section id="friends" title="Friends"><Friends code={u.code} /></Section>}
      <Section title="Deeper numbers" note={<>How your scores are moving. <ProTag /></>}><ProOnly what="Advanced personal statistics">{trend.length < 3 ? <p className="rounded-2xl border border-line bg-panel p-5 text-soft">Finish three rounds to see your trend.</p> : <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-line bg-panel p-5"><p className="font-bold">Last {trend.length} scores</p><div className="mt-4 flex h-36 items-end gap-1" role="img" aria-label="Recent scores, oldest first">{trend.map((r, i) => <span key={i} title={`${INFO[r.mode].name}: ${r.score}`} className="flex-1 rounded-t" style={{ height: `${Math.max(3, r.score)}%`, background: INFO[r.mode].color }} />)}</div><p className="num mt-3 text-[15px] text-soft">Average {mean(trend.map((r) => r.score)).toFixed(0)}. Last ten: {mean(trend.slice(-10).map((r) => r.score)).toFixed(0)}.</p></div>
        <div className="rounded-3xl border border-line bg-panel p-5"><p className="font-bold">By day of the week</p><ul className="num mt-3 space-y-1.5">{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => { const x = days.get(i); return <li key={d} className="grid grid-cols-[6.500rem_1fr_2.500rem] items-center gap-3 text-[15px]"><span>{d}</span><span className="h-3 rounded-full bg-raised"><span className="block h-full rounded-full bg-gradient-to-r from-blue to-violet" style={{ width: `${x ? mean(x) : 0}%` }} /></span><span className="text-right font-bold">{x ? mean(x).toFixed(0) : "–"}</span></li>; })}</ul></div></div>}</ProOnly></Section>
      <Section id="history" title="Game history">{!all.length ? <p className="rounded-2xl border border-line bg-panel p-5 text-soft">Nothing here yet. <Link href="/play" className="link">Play your first daily</Link></p> : <><ul className="overflow-hidden rounded-2xl border border-line bg-panel">{all.slice(0, more).map((r) => <li key={`${r.mode}${r.round}`} className="border-t border-line first:border-0"><Link href={`/play/${r.mode}?r=${r.round}`} className="num flex items-center gap-4 px-4 py-2.5 hover:bg-raised"><GameArt mode={r.mode} className="h-9 w-14 shrink-0" /><span className="min-w-0 flex-1"><span className="block font-bold">{INFO[r.mode].name}</span><span className="text-[14px] text-dim">{new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: r.day ? "UTC" : undefined }).format(new Date(r.day ?? r.at))}{r.day ? "" : parseRound(r.round)?.day ? ", archive" : ", practice"}</span></span><span className="score text-2xl">{r.score}</span></Link></li>)}</ul>{all.length > more && <button type="button" onClick={() => setMore(more + 25)} className="mt-3 rounded-full bg-raised px-5 py-2.5 font-bold">Show more</button>}</>}</Section>
    </div>
  );
}
