"use client";
import { useState } from "react";
import type { Metric, Team } from "@/lib/types";
import { better, leagueRange, standing, valueOf, type Span } from "@/lib/compare";
import { ordinal } from "@/lib/format";
import { TeamLogo } from "./team-logo";
import { Segmented } from "./ui";

const GROUPS: { title: string; keys: string[] }[] = [
  { title: "Scoring", keys: ["ppg", "oppg", "ortg", "drtg"] },
  { title: "Shooting", keys: ["fgp", "tpp", "efg", "o_efg"] },
  { title: "Control", keys: ["reb", "ast", "tovpg", "pace"] },
];

export function StatBars({ home, away, teams, metrics, colors }: { home: Team; away: Team; teams: Team[]; metrics: Metric[]; colors: { home: string; away: string } }) {
  const [span, setSpan] = useState<Span>("season");
  const rows = GROUPS.map((g) => ({ ...g, metrics: g.keys.flatMap((k) => metrics.find((m) => m.key === k) ?? []) })).filter((g) => g.metrics.length);
  const wins = { home: 0, away: 0 };
  for (const m of rows.flatMap((g) => g.metrics)) {
    const w = better(valueOf(away, m.key, span), valueOf(home, m.key, span), m);
    if (w) wins[w === "a" ? "away" : "home"]++;
  }
  return (
    <div className="rounded-2xl border border-line bg-panel p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3"><TeamLogo team={away} size={36} /><span className="score text-3xl">{wins.away}</span>
          <span className="text-[15px] text-dim">stats won</span><span className="score text-3xl">{wins.home}</span><TeamLogo team={home} size={36} /></div>
        {home.last10 && <Segmented label="Time span" value={span} onChange={setSpan} options={[{ value: "season", label: "Season" }, { value: "last10", label: "Last 10" }]} />}
      </div>
      <div className="mt-5 grid gap-x-10 gap-y-7 lg:grid-cols-3">
        {rows.map((g) => (
          <div key={g.title}><h3 className="mb-3 text-lg [font-stretch:112%]">{g.title}</h3>
            <div className="space-y-4">{g.metrics.map((m) => {
              const [a, h] = [valueOf(away, m.key, span), valueOf(home, m.key, span)];
              const range = leagueRange(teams, m.key, span);
              const w = better(a, h, m);
              const show = (v: number | null) => (v === null ? "–" : `${v.toFixed(m.decimals)}${m.unit}`);
              const rank = (t: Team) => (span === "season" && m.higherIsBetter !== null && t.ranks[m.key] ? ordinal(t.ranks[m.key]) : "");
              const bar = (v: number | null, color: string, win: boolean, end: boolean) => (
                <div className={`h-2.5 flex-1 overflow-hidden rounded-full bg-raised ${end ? "" : "flex justify-end"}`}><div className="grow h-full rounded-full" style={{ width: `${Math.max(4, standing(v, range, m) * 100)}%`, background: color, opacity: win || !w ? 1 : 0.45 }} /></div>
              );
              return (
                <div key={m.key}>
                  <div className="num flex items-baseline justify-between gap-2">
                    <span className={`text-lg ${w === "a" ? "font-extrabold" : "text-soft"}`}>{show(a)} <small className="text-[13px] font-normal text-dim">{rank(away)}</small></span>
                    <span className="text-center text-[15px] text-soft">{m.label}</span>
                    <span className={`text-right text-lg ${w === "b" ? "font-extrabold" : "text-soft"}`}><small className="text-[13px] font-normal text-dim">{rank(home)}</small> {show(h)}</span>
                  </div>
                  <div className="mt-1.5 flex gap-1.5" aria-hidden>{bar(a, colors.away, w === "a", false)}{bar(h, colors.home, w === "b", true)}</div>
                </div>
              );
            })}</div></div>
        ))}
      </div>
      <p className="mt-6 text-[14px] text-dim">A longer bar is closer to the best mark in the league. For points allowed, turnovers and defensive rating, lower numbers get longer bars.</p>
    </div>
  );
}
