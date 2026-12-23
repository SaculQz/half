"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { addDays, etDay, FIRST_DAY, INFO } from "@/lib/play/rounds";
import { MODES } from "@/lib/play/types";
import { useAuth } from "../auth/host";
import { useMe } from "../me";
import { Panel, Section } from "../ui";
import { BadgeArt, GameArt } from "./art";
import { PlayTile, ProLock } from "./lock";
import { call, useResults } from "./store";

const left = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, Number(x.value)])); const m = 1440 - p.hour * 60 - p.minute; return `${Math.floor(m / 60)}h ${m % 60}m`; };

export function Level({ xp, level, into, span }: { xp: number; level: number; into: number; span: number }) {
  return <div className="min-w-0 flex-1"><p className="num flex items-baseline justify-between gap-3"><span className="text-xl font-extrabold">Level {level}</span><span className="text-[15px] text-white/80">{xp.toLocaleString("en-US")} XP, {(span - into).toLocaleString("en-US")} to level {level + 1}</span></p><div className="mt-2 h-3.5 overflow-hidden rounded-full bg-night/60"><div className="grow h-full rounded-full bg-gradient-to-r from-[#ffb52e] via-[#ff6b57] to-[#ff7ac0]" style={{ width: `${(into / span) * 100}%` }} /></div></div>;
}

const MORE = [
  { href: "/play/practice", name: "Practice", line: "Extra rounds of any of the six games", mode: "trivia", pro: false },
  { href: "/play/survival", name: "Survival", line: "Trivia that keeps coming until you miss", mode: "survival", pro: true },
  { href: "/play/archive", name: "Archive", line: "Every daily you missed, still playable", mode: "career", pro: true },
  { href: "/play/practice", name: "Quiz Builder", line: "Pick the team, category and difficulty", mode: "grid", pro: true },
  { href: "/play/history", name: "History Collections", line: "Trivia by era, plus Finals and big nights", mode: "five", pro: true },
  { href: "/profile#deep", name: "Performance", line: "Trends, averages and your full game history", mode: "duel", pro: true },
] as const;

interface Top { off?: boolean; rows: { rank: number; name: string; score: number; me: boolean }[] }
function TopToday({ accounts, ready, signedIn, onJoin }: { accounts: boolean; ready: boolean; signedIn: boolean; onJoin: () => void }) {
  const [b, setB] = useState<Top | null>(null), [bad, setBad] = useState(false);
  useEffect(() => { if (accounts) call<Top>("/api/play/board?range=day").then(setB).catch(() => setBad(true)); }, [accounts]);
  return (
    <Panel className="flex flex-col p-5"><div className="flex items-baseline justify-between gap-3"><h2>Today&rsquo;s leaders</h2>{accounts && <Link href="/play/leaderboard" className="link text-[15px] font-semibold">Leaderboards</Link>}</div>
      {!ready || (accounts && !b && !bad) ? <div className="skeleton mt-4 h-28" /> : !accounts ? <p className="mt-2 text-soft">Leaderboards open together with accounts, which are not switched on yet. Until then your scores, streak and badges are kept on this device.</p>
        : bad ? <p className="mt-2 text-warn">The leaderboard could not be loaded. Try again in a moment.</p>
        : !b!.rows.length ? <p className="mt-2 text-soft">Nobody has finished a game today. First place is open.</p>
        : <ol className="num mt-3">{b!.rows.slice(0, 5).map((r) => <li key={r.name} className="flex items-center gap-3 border-t border-line py-2 first:border-0"><span className="score w-7 text-xl text-warn">{r.rank}</span><span className="min-w-0 flex-1 truncate font-bold">{r.name}{r.me && " (you)"}</span><span className="score text-xl">{r.score}</span></li>)}</ol>}
      {ready && accounts && !signedIn && <p className="mt-3 text-[15px] text-soft"><button type="button" onClick={onJoin} className="link tap font-bold">Create a free account</button> to get on the board.</p>}</Panel>
  );
}

export function Hub() {
  const { me, ready } = useMe();
  const { results, progress: p, error } = useResults(), { ask } = useAuth();
  const [now, setNow] = useState<{ day: string; left: string } | null>(null);
  useEffect(() => { const t = () => setNow({ day: etDay(), left: left() }); t(); const i = setInterval(t, 20_000); return () => clearInterval(i); }, []);
  const scored = Object.fromEntries((results ?? []).filter((r) => now && r.day === now.day).map((r) => [r.mode, r.score]));
  const n = Object.keys(scored).length, total = Object.values(scored).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-8">
      <section className="relative -mx-4 -mt-5 overflow-hidden bg-[radial-gradient(40rem_24rem_at_90%_-10%,#ff6b57,transparent_65%),radial-gradient(40rem_26rem_at_10%_120%,#7a35ff,transparent_65%),linear-gradient(120deg,#3b1378,#7d1650_60%,#a33a12)] p-5 sm:mx-0 sm:mt-0 sm:rounded-3xl sm:p-8">
        <h1 className="sm:!text-5xl">NBA Games</h1>
        <p className="mt-1.5 max-w-xl text-white/90 sm:text-lg">Six new challenges every day, the same ones for everybody.</p>
        <div className="num mt-5 grid grid-cols-[1fr_1fr_1fr_auto] gap-x-3 text-[13px] sm:flex sm:items-end sm:gap-x-10 sm:text-base">
          <p><span className="score block text-[1.750rem] whitespace-nowrap sm:text-5xl">{p ? `${n}/6` : "–"}</span><span className="text-white/85">played</span></p>
          <p><span className="score block text-[1.750rem] whitespace-nowrap sm:text-5xl">{p ? total : "–"}</span><span className="text-white/85">points</span></p>
          <p><span className="score block text-[1.750rem] whitespace-nowrap sm:text-5xl">{p ? p.streak : "–"}</span><span className="text-white/85">streak</span></p>
          {now && <p className="sm:ml-auto sm:text-right"><span className="score block text-[1.750rem] whitespace-nowrap sm:text-5xl">{now.left}</span><span className="text-white/85">to new games</span></p>}
        </div>
        {p && <div className="mt-5 flex"><Level {...p} /></div>}
        {p && now && p.streak > 0 && !p.playedToday.length && (!me.user || me.user.prefs.streak) && <p className="num mt-4 w-fit rounded-xl bg-night/60 px-4 py-2.5 font-semibold">Play any daily in the next {now.left} to keep your {p.streak}-day streak.</p>}
        {error && <p className="mt-4 rounded-xl bg-night/60 px-4 py-3">{error}</p>}
      </section>
      <section aria-label="Today's challenges" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">{MODES.map((m) => { const i = INFO[m], s = scored[m]; return (
        <Link key={m} href={`/play/${m}`} className="card relative flex flex-col overflow-hidden rounded-3xl" style={{ ["--a" as string]: i.color, ["--h" as string]: i.color, background: `radial-gradient(18rem 12rem at 80% 0%, color-mix(in oklab, ${i.color} 75%, transparent), transparent), linear-gradient(165deg, color-mix(in oklab, ${i.color} 45%, ${i.deep}), ${i.deep})` }}>
          <GameArt mode={m} className="logo mt-3 h-24 w-full sm:mt-4 sm:h-36" />
          <div className="flex flex-1 flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-end sm:p-5"><div><h2 className="!text-lg sm:!text-2xl">{i.name}</h2><p className="text-[14px] leading-snug text-white/90 sm:text-base">{i.line}</p></div>
            {s !== undefined ? <span className="num flex items-baseline justify-center gap-1.5 rounded-2xl bg-night/75 px-4 py-2" aria-label={`You scored ${s}`}><span className="score text-2xl sm:text-3xl">{s}</span><span className="text-[13px] text-white/75">pts</span></span> : <span className="rounded-full bg-white px-5 py-2 text-center text-[17px] font-extrabold text-[#0a0d20]">Play</span>}</div></Link>); })}</section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="flex flex-col p-5"><div className="flex items-baseline justify-between gap-3"><h2>Achievements</h2><Link href="/profile#badges" className="link text-[15px] font-semibold">Your progress</Link></div>
          <p className="num mt-1 text-[15px] text-dim">{p ? `${p.badges.filter((b) => b.earned).length} of ${p.badges.length} badges earned` : "Loading your badges"}</p>
          <ul className="mt-4 grid grid-cols-4 gap-2">{p && [...p.badges].sort((a, b) => Number(b.earned) - Number(a.earned) || b.have / b.need - a.have / a.need).slice(0, 4).map((b) => <li key={b.key} className="flex flex-col items-center text-center"><BadgeArt id={b.key} earned={b.earned} size={58} /><span className={`mt-1 text-[13px] leading-tight font-bold ${b.earned ? "" : "text-soft"}`}>{b.name}</span>{!b.earned && <span className="num text-[12px] text-dim">{Math.min(b.have, b.need)} of {b.need}</span>}</li>)}</ul></Panel>
        <TopToday accounts={me.accounts} ready={ready} signedIn={Boolean(me.user)} onJoin={() => ask("signup", "Leaderboards need a name to put on the board.")} />
      </div>
      <Section title="More ways to play" note="The six dailies are free for everyone, once a day each. Pro adds the rest."><div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">{MORE.map((x) => <PlayTile key={x.name} {...x} color={INFO[x.mode].color} deep={INFO[x.mode].deep} locked={ready && x.pro && !me.games} note={x.pro || !ready ? undefined : me.games ? "Unlimited" : me.user ? `${me.limits.practice} rounds a day. Unlimited with Pro` : "Free with an account"} />)}</div></Section>
      <p className="max-w-3xl text-[15px] text-dim">Every question and answer comes from official NBA records from 1996–97 to 2025–26. Points, XP and badges are for fun and have no cash value.</p>
    </div>
  );
}

export function Archive() {
  const { me, ready } = useMe();
  const { results } = useResults();
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(etDay()), []);
  if (!today || !ready) return <div className="skeleton h-64" />;
  const days: string[] = [];
  for (let d = addDays(today, -1); d >= FIRST_DAY && days.length < 60; d = addDays(d, -1)) days.push(d);
  const got = new Map((results ?? []).map((r) => [`${r.mode}${r.round}`, r.score]));
  if (!me.games) return <ProLock title="The archive" preview="list">Play any past daily, from the first one on. Archived rounds count toward your badges, not the leaderboards.</ProLock>;
  if (!days.length) return <p className="rounded-2xl border border-line bg-panel p-6 text-lg">The first daily challenges came out today, so there is nothing to look back on yet. They will collect here from tomorrow.</p>;
  return <ul className="space-y-3">{days.map((d) => <li key={d} className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-line bg-panel p-4"><span className="w-40 text-lg font-extrabold">{new Intl.DateTimeFormat("en-US", { weekday: "short", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(d))}</span><span className="grid flex-1 grid-cols-3 gap-2 sm:grid-cols-6">{MODES.map((m) => { const s = got.get(`${m}${d}`); return <Link key={m} href={`/play/${m}?r=${d}`} aria-label={`${INFO[m].name}${s !== undefined ? `, scored ${s}` : ""}`} className="rounded-xl p-1.5 text-center transition-transform hover:scale-105" style={{ background: `linear-gradient(165deg, color-mix(in oklab, ${INFO[m].color} 40%, ${INFO[m].deep}), ${INFO[m].deep})` }}><GameArt mode={m} className="mx-auto h-9" /><span className="num text-[14px] font-bold">{s ?? "Play"}</span></Link>; })}</span></li>)}</ul>;
}
