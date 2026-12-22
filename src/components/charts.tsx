"use client";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import type { ReactNode } from "react";
import type { Bin, TeamGame } from "@/lib/types";
import { day, pct, signed } from "@/lib/format";

const AXIS = { stroke: "#3c423c", tick: { fill: "#8a928a", fontSize: 12 }, tickLine: false } as const;
const GRID = { stroke: "#22261f", vertical: false } as const;
const LOSS = "#4b524b";

function Tip({ active, payload, render }: { active?: boolean; payload?: readonly any[]; render: (d: any) => ReactNode }) {
  if (!active || !payload?.length) return null;
  return <div className="num border border-rule bg-raised px-3 py-2 text-[13px] leading-snug">{render(payload[0].payload)}</div>;
}
const Frame = ({ label, height, children }: { label: string; height: number; children: ReactNode }) => (
  <div role="img" aria-label={label}>
    <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 520, height }}>{children as any}</ResponsiveContainer>
  </div>
);

export type NamedGame = TeamGame & { oppAbbr: string };
const gameTip = (d: NamedGame) => (
  <>
    <div className="font-medium">{d.won ? "Won" : "Lost"} {Math.max(d.pf, d.pa)}–{Math.min(d.pf, d.pa)} {d.home ? "vs" : "at"} {d.oppAbbr}</div>
    <div className="text-dim">{day(d.date)}, net rating {signed(d.net)}</div>
  </>
);

/** Per-game net rating. Bars below the line are losses, so sign carries the meaning and colour only helps. */
export function FormChart({ games, color, name, domain }: { games: NamedGame[]; color: string; name: string; domain: number }) {
  return (
    <Frame height={190} label={`${name}: net rating in each of the last ${games.length} games`}>
      <BarChart data={games} margin={{ top: 8, right: 0, left: -18, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid {...GRID} />
        <XAxis dataKey="gameId" tickFormatter={(_, i) => games[i]?.oppAbbr ?? ""} {...AXIS} axisLine={false} interval={0} tick={{ fill: "#8a928a", fontSize: 11 }} />
        <YAxis domain={[-domain, domain]} ticks={[-domain, -domain / 2, 0, domain / 2, domain]} tickFormatter={(v) => signed(v, 0)} {...AXIS} axisLine={false} />
        <Tooltip cursor={{ fill: "#ffffff0d" }} content={(p: any) => <Tip {...p} render={gameTip} />} isAnimationActive={false} />
        <ReferenceLine y={0} stroke="#8a928a" />
        <Bar dataKey="net" radius={[3, 3, 0, 0]} isAnimationActive={false}>
          {games.map((g) => <Cell key={g.gameId} fill={g.won ? color : LOSS} />)}
        </Bar>
      </BarChart>
    </Frame>
  );
}

export function SeasonChart({ games, color, name }: { games: NamedGame[]; color: string; name: string }) {
  const W = 5;
  const data = games.map((g, i) => {
    const s = games.slice(Math.max(0, i - W + 1), i + 1);
    return { ...g, i: i + 1, avg: i >= W - 1 ? s.reduce((t, x) => t + x.net, 0) / s.length : null };
  });
  return (
    <Frame height={260} label={`${name}: net rating by game with five-game average`}>
      <ComposedChart data={data} margin={{ top: 8, right: 4, left: -14, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="i" type="number" domain={[0.5, games.length + 0.5]} allowDecimals={false} tickCount={8} {...AXIS} axisLine={false} />
        <YAxis tickFormatter={(v) => signed(v, 0)} {...AXIS} axisLine={false} />
        <Tooltip cursor={{ fill: "#ffffff0d", stroke: "#3c423c" }} isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d) => <>{gameTip(d)}{d.avg !== null && <div className="text-dim">Five-game average {signed(d.avg)}</div>}</>} />} />
        <ReferenceLine y={0} stroke="#8a928a" />
        <Bar dataKey="net" fill={LOSS} maxBarSize={14} isAnimationActive={false} />
        <Line dataKey="avg" stroke={color} strokeWidth={2.25} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} connectNulls={false} />
      </ComposedChart>
    </Frame>
  );
}

export function CalibrationChart({ bins }: { bins: Bin[] }) {
  const data = bins.filter((b) => b.n >= 10 && b.predicted !== null && b.actual !== null)
    .map((b) => ({ ...b, x: b.predicted!, y: b.actual!, r: Math.min(9, 4 + Math.sqrt(b.n) / 6) }));
  return (
    <Frame height={300} label="Forecast probability against how often favorites actually won">
      <ComposedChart data={data} margin={{ top: 10, right: 12, left: -6, bottom: 18 }}>
        <CartesianGrid stroke="#22261f" />
        <XAxis dataKey="x" type="number" domain={[0.5, 1]} ticks={[0.5, 0.6, 0.7, 0.8, 0.9, 1]} tickFormatter={(v) => pct(v)} {...AXIS}
          label={{ value: "Forecast chance of winning", position: "insideBottom", offset: -12, fill: "#8a928a", fontSize: 12 }} />
        <YAxis dataKey="y" type="number" domain={[0.4, 1]} ticks={[0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]} tickFormatter={(v) => pct(v)} {...AXIS} />
        <ReferenceLine segment={[{ x: 0.5, y: 0.5 }, { x: 1, y: 1 }]} stroke="#8a928a" strokeDasharray="4 4" />
        <Tooltip cursor={false} isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d) => (<>
          <div className="font-medium">Won {pct(d.y, 1)} of {d.n.toLocaleString("en-US")} games</div><div className="text-dim">Average forecast {pct(d.x, 1)}</div></>)} />} />
        <Scatter dataKey="y" isAnimationActive={false} shape={(p: any) => <circle cx={p.cx} cy={p.cy} r={p.payload.r} fill="#5cb27a" stroke="#000" strokeWidth={2} />} />
      </ComposedChart>
    </Frame>
  );
}

export function AccuracyChart({ data, unit }: { data: { start: string; n: number; correct: number; accuracy: number | null; expected: number | null }[]; unit: string }) {
  return (
    <Frame height={240} label={`Share of winners picked per ${unit}`}>
      <ComposedChart data={data} margin={{ top: 8, right: 4, left: -10, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="start" tickFormatter={(d) => (unit === "month" ? new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(d)) : day(d).split(", ")[1])} {...AXIS} axisLine={false} minTickGap={22} />
        <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v) => pct(v)} {...AXIS} axisLine={false} />
        <Tooltip cursor={{ fill: "#ffffff0d" }} isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d) => (<>
          <div className="font-medium">{d.correct} of {d.n} correct ({pct(d.accuracy)})</div>
          <div className="text-dim">{unit === "day" ? day(d.start) : `${unit === "week" ? "Week" : "Month"} of ${day(d.start).split(", ")[1]}`}, expected {pct(d.expected)}</div></>)} />} />
        <Bar dataKey="accuracy" fill="#5cb27a" maxBarSize={34} radius={[3, 3, 0, 0]} isAnimationActive={false} />
        <Line dataKey="expected" stroke="#eef1ec" strokeWidth={1.75} dot={data.length === 1 ? { r: 3 } : false} isAnimationActive={false} />
      </ComposedChart>
    </Frame>
  );
}

export function HistoryChart({ points, name }: { points: { at: string; homeProb: number }[]; name: string }) {
  const data = points.map((p) => ({ ...p, t: Date.parse(p.at) }));
  return (
    <Frame height={160} label={`Recorded ${name} win probability over time`}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} tickFormatter={(v) => day(new Date(v).toISOString()).split(", ")[1]} {...AXIS} axisLine={false} />
        <YAxis domain={["dataMin - 0.03", "dataMax + 0.03"]} tickFormatter={(v) => pct(v)} {...AXIS} axisLine={false} />
        <Tooltip isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d) => <>{name} {pct(d.homeProb, 1)}</>} />} />
        <Line type="stepAfter" dataKey="homeProb" stroke="#5cb27a" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
      </LineChart>
    </Frame>
  );
}
