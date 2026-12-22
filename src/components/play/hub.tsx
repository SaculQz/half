"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { progress } from "@/lib/play/progress";
import { addDays, etDay, FIRST_DAY, INFO } from "@/lib/play/rounds";
import { MODES } from "@/lib/play/types";
import { ProTag, useMe } from "../me";
import { GameArt } from "./art";
import { useResults } from "./store";

const left = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, Number(x.value)])); const m = 1440 - p.hour * 60 - p.minute; return `${Math.floor(m / 60)}h ${m % 60}m`; };

export function Level({ xp, level, into, span }: { xp: number; level: number; into: number; span: number }) {
  return <div className="min-w-0 flex-1"><p className="num flex items-baseline justify-between gap-3"><span className="text-xl font-extrabold">Level {level}</span><span className="text-[15px] text-white/80">{xp.toLocaleString("en-US")} XP, {(span - into).toLocaleString("en-US")} to level {level + 1}</span></p><div className="mt-2 h-3.5 overflow-hidden rounded-full bg-night/60"><div className="grow h-full rounded-full bg-gradient-to-r from-[#ffb52e] via-[#ff6b57] to-[#ff7ac0]" style={{ width: `${(into / span) * 100}%` }} /></div></div>;
}

export function Hub() {
  const { me, ready } = useMe();
  const { results, error } = useResults();
  const [now, setNow] = useState<{ day: string; left: string } | null>(null);
  useEffect(() => { const t = () => setNow({ day: etDay(), left: left() }); t(); const i = setInterval(t, 20_000); return () => clearInterval(i); }, []);
  const p = results && now ? progress(results, now.day) : null;
  const scored = Object.fromEntries((results ?? []).filter((r) => now && r.day === now.day).map((r) => [r.mode, r.score]));
  const n = Object.keys(scored).length, total = Object.values(scored).reduce((a, b) => a + b, 0);
  const more = [
    { href: "/play/practice", name: "Practice", line: "Pick a category, difficulty or team", pro: true }, { href: `/play/survival`, name: "Survival", line: INFO.survival.line, pro: true },
    { href: "/play/archive", name: "Archive", line: "Play the days you missed", pro: true }, { href: "/play/leaderboard", name: "Leaderboards", line: "Today, this week and all time", pro: false },
    { href: "/play/profile", name: "Your progress", line: "Badges, bests and friends", pro: false },
  ];
  return (
    <div className="space-y-8">
      <section className="relative -mx-4 -mt-5 overflow-hidden bg-[radial-gradient(40rem_24rem_at_90%_-10%,#ff6b57,transparent_65%),radial-gradient(40rem_26rem_at_10%_120%,#7a35ff,transparent_65%),linear-gradient(120deg,#3b1378,#7d1650_60%,#a33a12)] p-5 sm:mx-0 sm:mt-0 sm:rounded-3xl sm:p-9">
        <h1 className="sm:!text-6xl">NBA Games</h1>
        <p className="mt-3 max-w-xl text-lg text-white/90 sm:text-xl">Six new challenges every day, the same ones for everybody.</p>
        <div className="num mt-6 flex flex-wrap items-end gap-x-10 gap-y-5">
          <p><span className="score block text-5xl">{p ? `${n}/6` : "–"}</span><span className="text-white/85">played today</span></p>
          <p><span className="score block text-5xl">{p ? total : "–"}</span><span className="text-white/85">points today</span></p>
          <p><span className="score block text-5xl">{p ? p.streak : "–"}</span><span className="text-white/85">day streak</span></p>
          {now && <p className="sm:ml-auto sm:text-right"><span className="score block text-5xl">{now.left}</span><span className="text-white/85">until new games</span></p>}
        </div>
        {p && <div className="mt-6 flex"><Level {...p} /></div>}
        {error && <p className="mt-4 rounded-xl bg-night/60 px-4 py-3">{error}</p>}
      </section>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{MODES.map((m) => { const i = INFO[m], s = scored[m]; return (
        <Link key={m} href={`/play/${m}`} className="card relative flex flex-col overflow-hidden rounded-3xl" style={{ ["--a" as string]: i.color, ["--h" as string]: i.color, background: `radial-gradient(18rem 12rem at 80% 0%, color-mix(in oklab, ${i.color} 75%, transparent), transparent), linear-gradient(165deg, color-mix(in oklab, ${i.color} 45%, ${i.deep}), ${i.deep})` }}>
          <GameArt mode={m} className="logo mt-4 h-36 w-full" />
          <div className="flex flex-1 items-end justify-between gap-3 p-5"><div><h2 className="!text-2xl">{i.name}</h2><p className="text-white/90">{i.line}</p></div>
            {s !== undefined ? <span className="score num rounded-2xl bg-night/75 px-4 py-2.5 text-3xl" aria-label={`You scored ${s}`}>{s}</span> : <span className="rounded-full bg-white px-5 py-2.5 text-lg font-extrabold text-[#0a0d20]">Play</span>}</div></Link>); })}</div>
      {ready && !me.accounts && <p className="rounded-2xl border border-line bg-panel px-5 py-4 text-soft">Accounts and leaderboards are not open yet. Until then your streak, XP and badges are kept on this device.</p>}
      {ready && me.accounts && !me.user && <p className="rounded-2xl border border-line bg-panel px-5 py-4 text-soft"><Link href="/play/profile" className="link">Make a free account</Link> to join the leaderboards and keep your progress on every device. Without one it stays on this device.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{more.map((x) => <Link key={x.href} href={x.href} className="card rounded-2xl border border-line bg-panel p-4" style={{ ["--a" as string]: "#ff6b57", ["--h" as string]: "#b57bff" }}><p className="text-lg font-extrabold">{x.name} {x.pro && <ProTag />}</p><p className="mt-1 text-[15px] text-soft">{x.line}</p></Link>)}</div>
      <p className="max-w-3xl text-[15px] text-dim">Every question and answer comes from official NBA records from 1996–97 to 2025–26. Points, XP and badges are for fun and have no cash value.</p>
    </div>
  );
}

export function Archive() {
  const { me } = useMe();
  const { results } = useResults();
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(etDay()), []);
  if (!today) return <div className="skeleton h-64" />;
  const days: string[] = [];
  for (let d = addDays(today, -1); d >= FIRST_DAY && days.length < 60; d = addDays(d, -1)) days.push(d);
  const got = new Map((results ?? []).map((r) => [`${r.mode}${r.round}`, r.score]));
  if (!me.pro) return <p className="rounded-2xl border border-line bg-panel p-6 text-lg">Past challenges are part of Pro. <Link href="/play/pro" className="link">See what is included</Link></p>;
  if (!days.length) return <p className="rounded-2xl border border-line bg-panel p-6 text-lg">The first daily challenges came out today, so there is nothing to look back on yet. They will collect here from tomorrow.</p>;
  return <ul className="space-y-3">{days.map((d) => <li key={d} className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-line bg-panel p-4"><span className="w-40 text-lg font-extrabold">{new Intl.DateTimeFormat("en-US", { weekday: "short", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(d))}</span><span className="grid flex-1 grid-cols-3 gap-2 sm:grid-cols-6">{MODES.map((m) => { const s = got.get(`${m}${d}`); return <Link key={m} href={`/play/${m}?r=${d}`} aria-label={`${INFO[m].name}${s !== undefined ? `, scored ${s}` : ""}`} className="rounded-xl p-1.5 text-center transition-transform hover:scale-105" style={{ background: `linear-gradient(165deg, color-mix(in oklab, ${INFO[m].color} 40%, ${INFO[m].deep}), ${INFO[m].deep})` }}><GameArt mode={m} className="mx-auto h-9" /><span className="num text-[14px] font-bold">{s ?? "Play"}</span></Link>; })}</span></li>)}</ul>;
}
