"use client";
import type { ReactNode } from "react";
import { INFO } from "@/lib/play/rounds";
import type { Badge } from "@/lib/play/progress";
import { MODES, type Mode } from "@/lib/play/types";
import type { Team } from "@/lib/types";
import { teamColor } from "@/lib/color";
import { Avatar, bannerStyle, type MiniTeam } from "../auth/look";
import { ProTag } from "../me";
import { GoldPro } from "../play/lock";
import { BadgeArt, GameArt } from "../play/art";
import { TeamLogo } from "../team-logo";

export interface Who { shown: string; name: string; avatar: string; photo: string | null; banner: string; pro: boolean; since: string | null }
/** Banner, picture and name. A guest gets the same shape without the personal parts. */
export function Hero({ who, team, action, note, children }: { who: Who | null; team: MiniTeam | null; action?: ReactNode; note?: ReactNode; children?: ReactNode }) {
  const c = team ? teamColor(team as Team) : "#6ba0ff";
  return (
    <section className="relative -mx-4 -mt-5 overflow-hidden border-line bg-panel sm:mx-0 sm:mt-0 sm:rounded-3xl sm:border">
      <div className="relative h-36 overflow-hidden sm:h-48" style={{ background: bannerStyle(who?.banner ?? "night", team) }}>{team && <TeamLogo team={team} size={300} eager ghost className="absolute -top-14 -right-12 max-w-none opacity-20" />}</div>
      <div className="h-1" style={{ background: c }} />
      <div className="px-4 pb-6 sm:px-8 sm:pb-8">
        <div className="flex items-end justify-between gap-4"><span className="relative -mt-14 block rounded-full bg-panel p-1.5 sm:-mt-18"><Avatar avatar={who?.avatar ?? "ball"} photo={who?.photo ?? null} size={116} className="ring-3 ring-[var(--c)]" /></span><span className="pb-1">{action}</span></div>
        <div className="mt-3"><h1 className="break-words">{who?.shown ?? "Your progress"}</h1>
          {who ? <p className="mt-1 text-lg text-soft">@{who.name}</p> : <p className="mt-1 text-soft">Kept on this device</p>}
          {who && <ul className="mt-3 flex flex-wrap items-center gap-2 text-[15px] font-semibold">
            <li>{who.pro ? <span className="inline-flex min-h-9 items-center gap-2 rounded-full bg-raised px-3.5"><ProTag /> member</span> : <span className="inline-flex min-h-9 items-center rounded-full bg-raised px-3.5">Free member</span>}</li>
            {team && <li className="inline-flex min-h-9 items-center gap-2 rounded-full pr-3.5 pl-1.5" style={{ background: `color-mix(in oklab, ${c} 24%, var(--color-night))` }}><TeamLogo team={team} size={26} eager />{team.fullName}</li>}
            {who.since && <li className="num inline-flex min-h-9 items-center rounded-full bg-raised px-3.5">Member since {new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", ...(who.since.length === 7 && { timeZone: "UTC" }) }).format(new Date(who.since))}</li>}</ul>}
          {note && <p className="mt-3 text-[15px] text-dim">{note}</p>}</div>
        {children && <div className="mt-5 flex">{children}</div>}
      </div>
    </section>
  );
}
export function Stats({ streak, best, quizzes, asked, right }: { streak: number; best: number; quizzes: number; asked: number; right: number }) {
  const rows: [string, string, string][] = [["Day streak", String(streak), streak ? "Play a daily each day to keep it" : "Play a daily to start one"], ["Longest streak", String(best), best === 1 ? "day" : "days"], ["Quizzes completed", quizzes.toLocaleString("en-US"), "all games"], ["Trivia accuracy", asked ? `${Math.round((100 * right) / asked)}%` : "–", asked ? `${right.toLocaleString("en-US")} of ${asked.toLocaleString("en-US")} questions` : "No trivia played yet"]];
  return <dl className="num grid grid-cols-2 gap-3 lg:grid-cols-4">{rows.map(([k, v, n]) => <div key={k} className="rounded-2xl border border-line bg-panel p-4 sm:p-5"><dt className="text-[15px] text-soft">{k}</dt><dd><span className="score mt-2 block text-4xl sm:text-5xl">{v}</span><span className="mt-2 block text-[14px] text-dim">{n}</span></dd></div>)}</dl>;
}
export function Badges({ list }: { list: Badge[] }) {
  return <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{[...list].sort((a, b) => Number(b.earned) - Number(a.earned)).map((b) => (
    <li key={b.key} className={`flex flex-col items-center rounded-2xl border p-4 text-center ${b.earned ? "border-rule bg-raised" : "border-line bg-panel"}`}><BadgeArt id={b.key} earned={b.earned} /><p className={`mt-2 font-extrabold ${b.earned ? "" : "text-soft"}`}>{b.name} {b.pro && <GoldPro />}</p><p className="mt-0.5 flex-1 text-[14px] text-dim">{b.what}</p>
      {b.earned ? <p className="mt-2 text-[13px] font-semibold text-good">{b.at ? `Earned ${new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(b.at))}` : "Earned"}</p>
        : <div className="mt-3 w-full"><div className="h-1.5 rounded-full bg-night" role="progressbar" aria-label={`${b.name} progress`} aria-valuenow={b.have} aria-valuemin={0} aria-valuemax={b.need}><div className="h-full rounded-full bg-blue" style={{ width: `${(b.have / b.need) * 100}%` }} /></div><p className="num mt-1 text-[13px] text-dim">{b.have} of {b.need}</p></div>}</li>))}</ul>;
}
export function Scores({ of }: { of: (m: Mode) => { best: number; played?: number; average?: number } | null }) {
  return <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{([...MODES, "survival"] as Mode[]).map((m) => { const s = of(m), none = !s || s.played === 0; return <li key={m} className="flex items-center gap-4 rounded-2xl p-4" style={{ background: `linear-gradient(120deg, ${INFO[m].deep}, var(--color-panel))` }}><GameArt mode={m} className="h-14 w-20 shrink-0" /><div className="num min-w-0 flex-1"><p className="font-extrabold">{INFO[m].name}</p><p className="text-[15px] text-white/75">{none ? "Not played yet" : s.played ? `${s.played} played, average ${s.average!.toFixed(m === "survival" ? 1 : 0)}` : "Best score"}</p></div><span className="score text-4xl">{none ? "–" : s.best}</span></li>; })}</ul>;
}
export type Standing = Record<"day" | "week" | "all", { players: number; rank: number | null; score: number | null }>;
export function Ranks({ r }: { r: Standing }) {
  return <dl className="num grid grid-cols-3 overflow-hidden rounded-3xl border border-line bg-panel text-center">{([["day", "Today"], ["week", "This week"], ["all", "All time"]] as const).map(([k, l]) => { const x = r[k]; return <div key={k} className="border-l border-line px-2 py-5 first:border-0"><dt className="text-[15px] text-soft">{l}</dt><dd><span className="score mt-2 block text-3xl min-[375px]:text-4xl sm:text-5xl">{x.rank ? `#${x.rank}` : "–"}</span><span className="mt-2 block text-[14px] text-dim">{x.rank ? `of ${x.players.toLocaleString("en-US")}, ${x.score!.toLocaleString("en-US")} pts` : "Not ranked yet"}</span></dd></div>; })}</dl>;
}
