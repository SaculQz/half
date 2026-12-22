"use client";
import { useMemo, useState } from "react";
import type { SeasonResult } from "@/lib/sim/season";
import type { SimDoc } from "@/lib/sim/types";
import type { Team } from "@/lib/types";
import { deepColor, teamColor } from "@/lib/color";
import { pct, signed } from "@/lib/format";
import { TeamLogo } from "../team-logo";
import { ProOnly, ProTag } from "../me";
import { Panel, Section } from "../ui";
import { Go, Progress, Quiet, Runs } from "./parts";
import { useSeason } from "./use-season";

const small = (x: number) => (x === 0 ? "–" : x < 0.001 ? "<0.1%" : pct(x, 1));
const STAGES = [["playoffs", "Playoffs"], ["semis", "Second round"], ["confFinals", "Conference finals"], ["finals", "Finals"], ["title", "Title"]] as const;

export function TitleSim({ sim, teams, initial }: { sim: SimDoc; teams: Team[]; initial: SeasonResult }) {
  const by = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])), [teams]);
  const { result, progress, error, run } = useSeason(initial);
  const [sims, setSims] = useState(10_000);
  const [who, setWho] = useState(initial.teams.reduce((a, b) => (a.title > b.title ? a : b)).id);
  const [points, setPoints] = useState(3);
  const [applied, setApplied] = useState<{ team: number; points: number } | null>(null);
  const list = [...result!.teams].sort((a, b) => b.title - a.title);
  const before = Object.fromEntries(initial.teams.map((t) => [t.id, t.title]));
  const top = list[0], rest = list.slice(1).filter((t) => t.title >= 0.001), t = by[top.id];
  const go = async (change: { team: number; points: number } | null) => { if (await run({ ...sim, adjust: change ? [{ ...change, games: Infinity }] : [] }, sims, 20270)) setApplied(change); };
  const diff = (id: number) => { const d = list.find((x) => x.id === id)!.title - before[id]; return applied && Math.abs(d) >= 0.003 ? <span className={`ml-2 text-[14px] font-bold ${d > 0 ? "text-good" : "text-bad"}`}>{signed(d * 100)}</span> : null; };
  return (
    <div className="space-y-12">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3"><Go busy={progress !== null} onClick={() => void go(applied)}>{progress !== null ? "Simulating…" : "Run it again"}</Go><Runs value={sims} onChange={setSims} />{applied && <Quiet onClick={() => void go(null)}>Undo change</Quiet>}</div>
        <Progress value={progress} />{error && <p className="text-warn">The simulation could not start in this browser. These are the results of our standard run.</p>}
        {applied && <p className="rounded-xl bg-blue/15 px-4 py-3 font-semibold">With the {by[applied.team].name} {Math.abs(applied.points)} points a game {applied.points > 0 ? "better" : "worse"} the rest of the way.</p>}
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-10" style={{ background: `radial-gradient(40rem 26rem at 85% 40%, ${teamColor(t)}, transparent 75%), linear-gradient(120deg, ${deepColor(t)}, #0c0f24)` }}>
          <TeamLogo team={t} size={420} ghost className="absolute -right-20 -bottom-24 max-w-none opacity-25 max-sm:!h-64 max-sm:!w-64" />
          <div className="relative flex items-center gap-5 sm:gap-10"><TeamLogo team={t} size={170} className="max-sm:!h-20 max-sm:!w-20" /><div><p className="text-lg text-white/85">Title favorites</p><h2 className="!text-3xl sm:!text-5xl">{t.fullName}</h2><p className="score mt-3 text-6xl sm:text-8xl">{pct(top.title)}{diff(top.id)}</p></div></div>
        </div>
        <ul className="num grid gap-2.5 md:grid-cols-2">{rest.map((x) => <li key={x.id} className="relative flex items-center gap-3 overflow-hidden rounded-xl border border-line bg-panel px-3 py-2"><span aria-hidden className="grow absolute inset-y-0 left-0" style={{ width: `${(x.title / top.title) * 100}%`, background: `linear-gradient(90deg, ${deepColor(by[x.id])}, ${teamColor(by[x.id])})`, opacity: 0.55 }} /><TeamLogo team={by[x.id]} size={36} className="relative" /><span className="relative flex-1 font-bold">{by[x.id].name}</span><span className="relative text-lg font-extrabold">{small(x.title)}{diff(x.id)}</span></li>)}</ul>
        <p className="text-[15px] text-dim">From {result!.sims.toLocaleString("en-US")} simulated seasons. {list.filter((x) => x.title < 0.001).length ? `${list.filter((x) => x.title < 0.001).length} teams won fewer than 1 in 1,000 and are not shown.` : ""}</p>
      </div>
      <Section title="What if?" note={<>Make one team better or worse for the rest of the season and see how the race shifts. <ProTag /></>}>
        <ProOnly what="Championship what-ifs"><Panel className="flex flex-wrap items-end gap-6 p-5 sm:p-6">
          <label className="text-[14px] text-dim">Team<select value={who} onChange={(e) => setWho(Number(e.target.value))} className="mt-1 block rounded-xl border border-line bg-night px-3 py-2.5 text-[16px] font-semibold text-ink">{[...teams].sort((a, b) => a.fullName.localeCompare(b.fullName)).map((x) => <option key={x.id} value={x.id}>{x.fullName}</option>)}</select></label>
          <label className="min-w-0 flex-1 basis-64 text-[14px] text-dim">Change: <b className="num text-[17px] text-ink">{signed(points, 0)} points a game</b><input type="range" min={-10} max={10} step={1} value={points} onChange={(e) => setPoints(Number(e.target.value))} className="mt-3 block w-full accent-[#4b8bff]" /></label>
          <Go busy={progress !== null} disabled={!points} onClick={() => void go({ team: who, points })}>See the effect</Go>
          <p className="basis-full text-[15px] text-dim">For scale, losing its best player costs a typical team about 1.5 points a game by this model, and as much as 5 for the biggest stars.</p></Panel></ProOnly>
      </Section>
      <Section title="The road to the title" note="Chance of reaching each stage.">
        <div className="overflow-x-auto rounded-2xl border border-line bg-panel"><table className="num whitespace-nowrap"><thead><tr><th className="sticky left-0 z-10 bg-panel px-4 py-3 text-left">Team</th>{STAGES.map(([k, l]) => <th key={k} className="px-3 text-center">{l}</th>)}</tr></thead>
          <tbody>{list.filter((x) => x.playoffs >= 0.005).map((x) => <tr key={x.id} className="border-t border-line"><td className="sticky left-0 z-10 bg-panel px-4 py-2"><span className="flex items-center gap-3 font-bold"><TeamLogo team={by[x.id]} size={28} />{by[x.id].abbr}</span></td>{STAGES.map(([k]) => <td key={k} className="px-3 text-center font-semibold" style={{ background: `color-mix(in oklab, ${k === "title" ? "#9a6bff" : "#2f6cf0"} ${Math.round(Math.sqrt(x[k]) * 75)}%, transparent)` }}>{small(x[k])}</td>)}</tr>)}</tbody></table></div>
      </Section>
    </div>
  );
}
