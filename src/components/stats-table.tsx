"use client";
import Link from "next/link";
import { useState } from "react";
import type { Metric, Team } from "@/lib/types";
import { leagueRange, standing } from "@/lib/compare";
import { signed } from "@/lib/format";
import { TeamLogo } from "./team-logo";
import { Segmented } from "./ui";

type View = "ratings" | "box";
const COLS: Record<View, [string, string][]> = {
  ratings: [["net", "Net rating"], ["ortg", "Offense"], ["drtg", "Defense"], ["pace", "Pace"], ["efg", "eFG%"], ["netL10", "Net, last 10"], ["sos", "Schedule"], ["elo", "Elo"]],
  box: [["ppg", "Points"], ["oppg", "Allowed"], ["fgp", "FG%"], ["tpp", "3P%"], ["reb", "Rebounds"], ["ast", "Assists"], ["tovpg", "Turnovers"], ["orb", "Off. reb %"]],
};
const EXTRA: Metric[] = [
  { key: "netL10", label: "Net rating, last 10", higherIsBetter: true, decimals: 1, unit: "" },
  { key: "sos", label: "Average opponent strength", higherIsBetter: null, decimals: 1, unit: "" },
  { key: "elo", label: "Elo rating, 1500 is average", higherIsBetter: true, decimals: 0, unit: "" },
];
const PLUS = new Set(["net", "netL10", "sos"]);

export function StatsTable({ teams, metrics }: { teams: Team[]; metrics: Metric[] }) {
  const [view, setView] = useState<View>("ratings");
  const [sort, setSort] = useState({ key: "net", flip: false });
  const all = [...metrics, ...EXTRA];
  const cols = COLS[view].flatMap(([k, short]) => { const m = all.find((x) => x.key === k); return m && teams.some((t) => t.values[k] != null) ? [{ ...m, short }] : []; });
  const m = all.find((x) => x.key === sort.key)!;
  const dir = (m.higherIsBetter === false ? 1 : -1) * (sort.flip ? -1 : 1);
  const sorted = [...teams].sort((a, b) => dir * ((a.values[sort.key] ?? 0) - (b.values[sort.key] ?? 0)));
  const change = (v: View) => { setView(v); setSort({ key: COLS[v][0][0], flip: false }); };
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {metrics.some((x) => x.key === "ppg") && <Segmented label="Stats shown" value={view} onChange={change} options={[{ value: "ratings", label: "Ratings" }, { value: "box", label: "Per game" }]} />}
        <p className="text-[15px] text-dim">Brighter blue is better. Tap a heading to sort.</p></div>
      <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
        <table className="num whitespace-nowrap">
          <thead><tr><th className="sticky left-0 z-10 bg-panel py-1 pl-4 text-left">Team</th>
            {cols.map((c) => <th key={c.key} aria-sort={sort.key === c.key ? (dir === 1 ? "ascending" : "descending") : undefined}>
              <button type="button" title={c.label} onClick={() => setSort((s) => ({ key: c.key, flip: s.key === c.key ? !s.flip : false }))}
                className={`w-full px-3 py-3 font-semibold hover:text-ink ${sort.key === c.key ? "text-blue" : ""}`}>{c.short}<span aria-hidden className="inline-block w-3">{sort.key === c.key ? (dir === 1 ? "↑" : "↓") : ""}</span></button></th>)}</tr></thead>
          <tbody>{sorted.map((t, i) => (
            <tr key={t.id} className="border-t border-line">
              <td className="sticky left-0 z-10 bg-panel pr-3 pl-4"><Link href={`/teams/${t.slug}`} className="flex items-center gap-3 py-2 font-bold hover:underline"><span className="w-5 text-right font-normal text-dim">{i + 1}</span><TeamLogo team={t} size={32} /><span className="hidden sm:inline">{t.name}</span><span className="sm:hidden">{t.abbr}</span></Link></td>
              {cols.map((c) => { const x = t.values[c.key]; const s = c.higherIsBetter === null ? 0 : standing(x ?? null, leagueRange(teams, c.key, "season"), c);
                return <td key={c.key} className={`px-3 text-center ${sort.key === c.key ? "font-extrabold" : ""}`} style={{ background: `color-mix(in oklab, #2f6cf0 ${Math.round(s * s * 78)}%, transparent)` }}>{x == null ? "–" : PLUS.has(c.key) ? signed(x) : x.toFixed(c.decimals)}</td>; })}
            </tr>))}</tbody>
        </table>
      </div>
      <p className="mt-3 text-[14px] text-dim">Possessions are estimated from box scores, so ratings can differ slightly from NBA.com.</p>
    </div>
  );
}
