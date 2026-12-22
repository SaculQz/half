"use client";
import { useState } from "react";
import { Bar, Cell, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PlayerGame } from "@/lib/gems";
import { day } from "@/lib/format";
import { Segmented } from "../ui";

type Key = "gs" | "pts" | "ts" | "min";
const TITLES: Record<Key, string> = { gs: "Game Score", pts: "Points", ts: "True shooting", min: "Minutes" };
const WHAT: Record<Key, string> = { gs: "One number for the whole box score. About 10 is an average starter's night, 20 is excellent.", pts: "Points in each game.", ts: "Shooting efficiency counting threes and free throws. Single games swing wildly, so follow the line.", min: "Minutes played in each game." };

export function GameLog({ games, abbr, color, leagueTs, name }: { games: PlayerGame[]; abbr: Record<number, string>; color: string; leagueTs: number; name: string }) {
  const [k, setK] = useState<Key>("gs");
  const W = k === "ts" ? 10 : 5;
  const value = (g: PlayerGame) => (k === "ts" ? (g.fga + 0.44 * g.fta >= 3 ? (50 * g.pts) / (g.fga + 0.44 * g.fta) : null) : g[k]);
  const data = games.map((g, i) => {
    const s = games.slice(Math.max(0, i - W + 1), i + 1);
    const att = s.reduce((a, x) => a + x.fga + 0.44 * x.fta, 0);
    const avg = i < W - 1 ? null : k === "ts" ? (att ? (50 * s.reduce((a, x) => a + x.pts, 0)) / att : null) : s.reduce((a, x) => a + (x[k] as number), 0) / s.length;
    return { ...g, i, v: value(g), avg };
  });
  return (
    <div>
      <Segmented label="Stat" value={k} onChange={setK} options={(Object.keys(TITLES) as Key[]).map((v) => ({ value: v, label: TITLES[v] }))} />
      <p className="mt-3 text-[15px] text-dim">{WHAT[k]} The white line is the {W}-game average; the last 10 games are in full color.</p>
      <div role="img" aria-label={`${name}: ${TITLES[k]} by game`} className="mt-3 overflow-hidden">
        <ResponsiveContainer width="100%" height={300} initialDimension={{ width: 520, height: 300 }}>
          <ComposedChart data={data} margin={{ top: 8, right: 4, left: -14, bottom: 0 }}>
            <CartesianGrid stroke="#1f2550" vertical={false} />
            <XAxis dataKey="i" tickFormatter={(i) => day(games[i]?.d ?? "").split(", ")[1] ?? ""} tick={{ fill: "#c0c5e4", fontSize: 13 }} tickLine={false} axisLine={false} minTickGap={40} />
            <YAxis tick={{ fill: "#c0c5e4", fontSize: 13 }} tickLine={false} axisLine={false} domain={k === "ts" ? [0, 100] : undefined} unit={k === "ts" ? "%" : ""} width={56} />
            <Tooltip cursor={{ fill: "#ffffff12" }} isAnimationActive={false} content={(p: any) => { const d = p.active && p.payload?.[0]?.payload; return d ? (
              <div className="num rounded-xl border border-rule bg-raised px-3.5 py-2.5 text-[15px] leading-snug shadow-xl"><div className="font-bold">{d.pts} points, {d.reb} rebounds, {d.ast} assists</div><div className="text-soft">{day(d.d)}, {d.h ? "vs" : "at"} {abbr[d.o] ?? "?"}, {d.w ? "won" : "lost"}, {d.min} minutes</div><div className="text-soft">Game Score {d.gs}{d.avg !== null && `, ${W}-game average ${d.avg.toFixed(1)}`}</div></div>) : null; }} />
            {k === "ts" && <ReferenceLine y={leagueTs} stroke="#939ac2" strokeDasharray="5 5" />}{k === "gs" && <ReferenceLine y={0} stroke="#939ac2" />}
            <Bar dataKey="v" radius={[4, 4, 0, 0]} maxBarSize={20} animationDuration={400}>{data.map((d) => <Cell key={d.i} fill={color} fillOpacity={d.i >= data.length - 10 ? 0.95 : 0.4} />)}</Bar>
            <Line dataKey="avg" stroke="#fff" strokeWidth={3} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {k === "ts" && <p className="mt-1 text-[14px] text-dim">Dashed line: league average, {leagueTs}%.</p>}
    </div>
  );
}
