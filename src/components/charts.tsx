"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, LineChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import type { ReactNode } from "react";
import type { Bin, Team, TeamGame } from "@/lib/types";
import { deepColor } from "@/lib/color";
import { day, pct, signed } from "@/lib/format";

const AXIS = { stroke: "#3b4380", tick: { fill: "#c0c5e4", fontSize: 13 }, tickLine: false } as const;
const GRID = { stroke: "#1f2550", vertical: false } as const;
const LOSS = "#4a5180";
const BLUE = "#4b8bff";

function Tip({ active, payload, render }: { active?: boolean; payload?: readonly any[]; render: (d: any) => ReactNode }) {
  if (!active || !payload?.length) return null;
  return <div className="num rounded-xl border border-rule bg-raised px-3.5 py-2.5 text-[15px] leading-snug shadow-xl">{render(payload[0].payload)}</div>;
}
const Frame = ({ label, height, children }: { label: string; height: number; children: ReactNode }) => (
  <div role="img" aria-label={label} className="overflow-hidden">
    <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 520, height }}>{children as any}</ResponsiveContainer>
  </div>
);

export type NamedGame = TeamGame & { oppAbbr: string };
const gameTip = (d: NamedGame) => (
  <>
    <div className="font-bold">{d.won ? "Won" : "Lost"} {Math.max(d.pf, d.pa)}–{Math.min(d.pf, d.pa)} {d.home ? "vs" : "at"} {d.oppAbbr}</div>
    <div className="text-soft">{day(d.date)}</div>
  </>
);

/** Winning or losing margin per game. Direction carries the result; colour only reinforces it. */
export function MarginChart({ games, color, name, domain }: { games: NamedGame[]; color: string; name: string; domain: number }) {
  const data = games.map((g) => ({ ...g, margin: g.pf - g.pa }));
  return (
    <Frame height={220} label={`${name}: margin in each of the last ${games.length} games`}>
      <BarChart data={data} margin={{ top: 8, right: 0, left: -16, bottom: 0 }} barCategoryGap="18%">
        <CartesianGrid {...GRID} />
        <XAxis dataKey="gameId" tickFormatter={(_, i) => games[i]?.oppAbbr ?? ""} {...AXIS} axisLine={false} interval={0} angle={-45} textAnchor="end" height={44} tick={{ fill: "#c0c5e4", fontSize: 12 }} />
        <YAxis domain={[-domain, domain]} ticks={[-domain, 0, domain]} tickFormatter={(v) => signed(v, 0)} {...AXIS} axisLine={false} />
        <Tooltip cursor={{ fill: "#ffffff12" }} content={(p: any) => <Tip {...p} render={gameTip} />} isAnimationActive={false} />
        <ReferenceLine y={0} stroke="#939ac2" />
        <Bar dataKey="margin" radius={[5, 5, 0, 0]} animationDuration={500}>{data.map((g) => <Cell key={g.gameId} fill={g.won ? color : LOSS} />)}</Bar>
      </BarChart>
    </Frame>
  );
}

/** League percentile in six areas; the outer edge is first of 30. */
export function MatchRadar({ home, away, colors }: { home: Team; away: Team; colors: { home: string; away: string } }) {
  const axes: [string, string][] = [["ortg", "Offense"], ["efg", "Shooting"], ["orb", "Rebounding"], ["drtg", "Defense"], ["o_tov", "Pressure"], ["tov", "Ball care"]];
  const score = (t: Team, k: string) => (t.ranks[k] ? Math.round(((30 - t.ranks[k]) / 29) * 100) : 0);
  const data = axes.map(([k, label]) => ({ label, h: score(home, k), a: score(away, k), hr: home.ranks[k], ar: away.ranks[k] }));
  return (
    <Frame height={380} label={`${home.name} and ${away.name} league rank in six areas`}>
      <RadarChart data={data} outerRadius="68%">
        <PolarGrid stroke="#2f3768" /><PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
        <PolarAngleAxis dataKey="label" tick={{ fill: "#c0c5e4", fontSize: 14 }} />
        <Radar dataKey="a" stroke={colors.away} strokeWidth={3} fill={colors.away} fillOpacity={0.22} animationDuration={600} />
        <Radar dataKey="h" stroke={colors.home} strokeWidth={3} fill={colors.home} fillOpacity={0.22} animationDuration={600} />
        <Tooltip isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d) => <><div className="font-bold">{d.label}</div><div>{away.name}: {d.ar} of 30</div><div>{home.name}: {d.hr} of 30</div></>} />} />
      </RadarChart>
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
    <Frame height={300} label={`${name}: net rating by game with five-game average`}>
      <ComposedChart data={data} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="i" type="number" domain={[0.5, games.length + 0.5]} allowDecimals={false} tickCount={8} {...AXIS} axisLine={false} />
        <YAxis tickFormatter={(v) => signed(v, 0)} {...AXIS} axisLine={false} />
        <Tooltip cursor={{ fill: "#ffffff12", stroke: "#3b4380" }} isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d) => <>{gameTip(d)}<div className="text-soft">Net rating {signed(d.net)}{d.avg !== null && `, five-game average ${signed(d.avg)}`}</div></>} />} />
        <ReferenceLine y={0} stroke="#939ac2" />
        <Bar dataKey="net" maxBarSize={16} radius={[3, 3, 0, 0]} animationDuration={500}>{data.map((g) => <Cell key={g.gameId} fill={g.won ? color : LOSS} fillOpacity={0.55} />)}</Bar>
        <Line dataKey="avg" stroke="#ffffff" strokeWidth={3} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} connectNulls={false} />
      </ComposedChart>
    </Frame>
  );
}

function LogoDot({ cx, cy, payload: t, active, onHover }: { cx?: number; cy?: number; payload?: Team; active: number | null; onHover: (id: number | null) => void }) {
  const [failed, setFailed] = useState(false);
  if (cx === undefined || cy === undefined || !t) return null;
  const s = active === t.id ? 58 : 40;
  return (
    <g onMouseEnter={() => onHover(t.id)} onMouseLeave={() => onHover(null)} style={{ cursor: "pointer" }} opacity={active && active !== t.id ? 0.35 : 1}>
      {failed ? <><circle cx={cx} cy={cy} r={s / 2.4} fill={deepColor(t)} stroke="#ffffff55" /><text x={cx} y={cy + 4} textAnchor="middle" fill="#fff" fontSize={11} fontWeight={800}>{t.abbr}</text></>
        : <image href={t.logo} x={cx - s / 2} y={cy - s / 2} width={s} height={s} onError={() => setFailed(true)} />}
    </g>
  );
}

/** Offense against defense for all 30 teams. Up and to the right is better at both. */
export function LeagueMap({ teams }: { teams: Team[] }) {
  const router = useRouter();
  const [active, setActive] = useState<number | null>(null);
  const data = teams.filter((t) => t.values.ortg != null).map((t) => ({ ...t, x: t.values.ortg!, y: t.values.drtg! }));
  if (!data.length) return null;
  const mean = (k: "x" | "y") => data.reduce((s, d) => s + d[k], 0) / data.length;
  const pad = (k: "x" | "y"): [number, number] => [Math.floor(Math.min(...data.map((d) => d[k])) - 1), Math.ceil(Math.max(...data.map((d) => d[k])) + 1)];
  return (
    <div className="relative">
      <Frame height={460} label="Every team by offensive and defensive rating">
        <ScatterChart margin={{ top: 16, right: 20, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="#1a2047" />
          <XAxis dataKey="x" type="number" domain={pad("x")} tickCount={6} allowDecimals={false} {...AXIS} />
          <YAxis dataKey="y" type="number" reversed domain={pad("y")} tickCount={6} allowDecimals={false} {...AXIS} />
          <ReferenceLine x={mean("x")} stroke="#5a63a5" strokeDasharray="5 5" /><ReferenceLine y={mean("y")} stroke="#5a63a5" strokeDasharray="5 5" />
          <Tooltip cursor={false} isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d: Team) => <><div className="font-bold">{d.fullName}</div><div>Offense {d.values.ortg?.toFixed(1)} (rank {d.ranks.ortg})</div><div>Defense {d.values.drtg?.toFixed(1)} (rank {d.ranks.drtg})</div></>} />} />
          <Scatter data={data} isAnimationActive={false} onClick={(d: any) => router.push(`/teams/${d.slug ?? d.payload?.slug}`)} shape={(p: any) => <LogoDot {...p} active={active} onHover={setActive} />} />
        </ScatterChart>
      </Frame>
    </div>
  );
}

export function CalibrationChart({ bins }: { bins: Bin[] }) {
  const data = bins.filter((b) => b.n >= 10 && b.predicted !== null && b.actual !== null)
    .map((b) => ({ ...b, x: b.predicted!, y: b.actual!, r: Math.min(13, 6 + Math.sqrt(b.n) / 5) }));
  return (
    <Frame height={340} label="Forecast probability against how often favorites actually won">
      <ComposedChart data={data} margin={{ top: 10, right: 16, left: -2, bottom: 20 }}>
        <CartesianGrid stroke="#1a2047" />
        <XAxis dataKey="x" type="number" domain={[0.5, 1]} ticks={[0.5, 0.6, 0.7, 0.8, 0.9, 1]} tickFormatter={(v) => pct(v)} {...AXIS}
          label={{ value: "What the model said", position: "insideBottom", offset: -14, fill: "#c0c5e4", fontSize: 14 }} />
        <YAxis dataKey="y" type="number" domain={[0.4, 1]} ticks={[0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]} tickFormatter={(v) => pct(v)} {...AXIS} />
        <ReferenceLine segment={[{ x: 0.5, y: 0.5 }, { x: 1, y: 1 }]} stroke="#9a6bff" strokeWidth={2} strokeDasharray="6 5" />
        <Tooltip cursor={false} isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d) => (<><div className="font-bold">Won {pct(d.y, 1)} of {d.n.toLocaleString("en-US")} games</div><div className="text-soft">Average forecast {pct(d.x, 1)}</div></>)} />} />
        <Scatter dataKey="y" isAnimationActive={false} shape={(p: any) => <circle cx={p.cx} cy={p.cy} r={p.payload.r} fill={BLUE} stroke="#11142c" strokeWidth={2} />} />
      </ComposedChart>
    </Frame>
  );
}

export function AccuracyChart({ data, unit }: { data: { start: string; n: number; correct: number; accuracy: number | null; expected: number | null }[]; unit: string }) {
  return (
    <Frame height={280} label={`Share of winners picked per ${unit}`}>
      <ComposedChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
        <defs><linearGradient id="acc" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#6ea1ff" /><stop offset="1" stopColor="#7a4fe0" /></linearGradient></defs>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="start" tickFormatter={(d) => (unit === "month" ? new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(d)) : day(d).split(", ")[1])} {...AXIS} axisLine={false} minTickGap={22} />
        <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v) => pct(v)} {...AXIS} axisLine={false} />
        <Tooltip cursor={{ fill: "#ffffff12" }} isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d) => (<>
          <div className="font-bold">{d.correct} of {d.n} correct ({pct(d.accuracy)})</div>
          <div className="text-soft">{unit === "day" ? day(d.start) : `${unit === "week" ? "Week" : "Month"} of ${day(d.start).split(", ")[1]}`}, expected {pct(d.expected)}</div></>)} />} />
        <Bar dataKey="accuracy" fill="url(#acc)" maxBarSize={44} radius={[6, 6, 0, 0]} animationDuration={500} />
        <Line dataKey="expected" stroke="#ffffff" strokeWidth={2.5} dot={data.length === 1 ? { r: 4 } : false} isAnimationActive={false} />
      </ComposedChart>
    </Frame>
  );
}

export function HistoryChart({ points, name, color }: { points: { at: string; homeProb: number }[]; name: string; color: string }) {
  const data = points.map((p) => ({ ...p, t: Date.parse(p.at) }));
  return (
    <Frame height={190} label={`Recorded ${name} win probability over time`}>
      <LineChart data={data} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} tickCount={4} tickFormatter={(v) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric" }).format(v)} {...AXIS} axisLine={false} minTickGap={40} />
        <YAxis domain={[(m: number) => Math.max(0, m - 0.04), (m: number) => Math.min(1, m + 0.04)]} tickFormatter={(v) => pct(v)} {...AXIS} axisLine={false} />
        <Tooltip isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d) => <><div className="font-bold">{name} {pct(d.homeProb, 1)}</div><div className="text-soft">{day(d.at)}</div></>} />} />
        <Line type="stepAfter" dataKey="homeProb" stroke={color} strokeWidth={3} dot={{ r: 5, fill: color, strokeWidth: 0 }} isAnimationActive={false} />
      </LineChart>
    </Frame>
  );
}

const minute = (t: number) => (t < 48 ? `Q${Math.floor(t / 12) + 1}` : t < 53 ? "OT" : `${Math.floor((t - 48) / 5) + 1}OT`);
const moment = (t: number, end: number) => (t >= end ? "Latest" : minute(t));
const quarters = (end: number) => [0, 12, 24, 36, 48, 53, 58, 63, 68].filter((x) => x < end - 0.5);
type Two = { home: { name: string; color: string }; away: { name: string; color: string } };
/** Who led and by how much after every basket. Home is above the line, away below. */
export function LeadChart({ flow, home, away, end }: { flow: { t: number; m: number; h: number; a: number }[]; end: number } & Two) {
  const data = [{ t: 0, m: 0, h: 0, a: 0 }, ...flow, ...(flow.length ? [{ ...flow.at(-1)!, t: end }] : [])].map((x) => ({ ...x, up: Math.max(0, x.m), down: Math.min(0, x.m) })), top = Math.max(5, ...data.map((d) => Math.abs(d.m)));
  return (
    <Frame height={210} label={`Lead through the game, ${home.name} above the line and ${away.name} below`}>
      <AreaChart data={data} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
        <CartesianGrid {...GRID} /><XAxis dataKey="t" type="number" domain={[0, end]} ticks={quarters(end)} tickFormatter={minute} {...AXIS} axisLine={false} />
        <YAxis domain={[-top, top]} ticks={[-top, 0, top]} tickFormatter={(v) => String(Math.abs(v))} {...AXIS} axisLine={false} />
        <Tooltip isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d) => <><div className="font-bold">{d.m === 0 ? "Tied" : `${d.m > 0 ? home.name : away.name} by ${Math.abs(d.m)}`}</div><div className="text-soft">{away.name} {d.a}, {home.name} {d.h}</div></>} />} />
        <Area type="stepAfter" dataKey="up" stroke={home.color} strokeWidth={2} fill={home.color} fillOpacity={0.45} isAnimationActive={false} activeDot={false} /><Area type="stepAfter" dataKey="down" stroke={away.color} strokeWidth={2} fill={away.color} fillOpacity={0.45} isAnimationActive={false} activeDot={false} />
        <ReferenceLine y={0} stroke="#939ac2" />
      </AreaChart>
    </Frame>
  );
}
/** ESPN's win probability after each play of a finished game. */
export function WinChart({ points, home, away }: { points: { t: number; p: number }[] } & Two) {
  const end = points.at(-1)!.t;
  return (
    <Frame height={230} label={`ESPN win probability through the game, ${home.name} at the top and ${away.name} at the bottom`}>
      <LineChart data={points} margin={{ top: 8, right: 6, left: -8, bottom: 0 }}>
        <CartesianGrid {...GRID} /><XAxis dataKey="t" type="number" domain={[0, end]} ticks={quarters(end)} tickFormatter={minute} {...AXIS} axisLine={false} />
        <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v) => pct(Math.max(v, 1 - v))} {...AXIS} axisLine={false} />
        <ReferenceLine y={0.5} stroke="#939ac2" strokeDasharray="4 4" />
        <Tooltip isAnimationActive={false} content={(p: any) => <Tip {...p} render={(d) => <><div className="font-bold">{d.p >= 0.5 ? home.name : away.name} {pct(Math.max(d.p, 1 - d.p))}</div><div className="text-soft">{moment(d.t, end)}</div></>} />} />
        <Line type="linear" dataKey="p" stroke="#f6f7ff" strokeWidth={2.500} dot={false} isAnimationActive={false} />
      </LineChart>
    </Frame>
  );
}
