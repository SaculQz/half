"use client";
import { useMemo, useState } from "react";
import type { SeasonResult, TeamOutcome } from "@/lib/sim/season";
import type { SimDoc } from "@/lib/sim/types";
import type { Team } from "@/lib/types";
import { teamColor } from "@/lib/color";
import { pct } from "@/lib/format";
import { TeamLogo } from "../team-logo";
import { Panel, Segmented } from "../ui";
import { Go, Progress, Quiet, Runs } from "./parts";
import { useSeason } from "./use-season";
import { BracketView } from "./bracket-view";

const chance = (x: number) => (x === 0 ? "0%" : x < 0.01 ? "<1%" : x > 0.99 && x < 1 ? ">99%" : pct(x));

function Row({ t, team, open, onOpen, place }: { t: TeamOutcome; team: Team; open: boolean; onOpen: () => void; place: number }) {
  const c = teamColor(team), at = (w: number) => `${((w - 10) / 62) * 100}%`;
  const peak = Math.max(...t.dist);
  return (
    <li className={`border-line ${place === 7 || place === 11 ? "border-t-2 border-t-rule" : "border-t first:border-0"}`}>
      <button type="button" onClick={onOpen} aria-expanded={open} className="num grid w-full grid-cols-[1.500rem_2.250rem_1fr_3.250rem_3.250rem] items-center gap-2 px-3 py-2 text-left hover:bg-raised sm:grid-cols-[1.500rem_2.250rem_6.500rem_1fr_3.250rem_3.500rem_3.500rem] sm:px-4">
        <span className="text-right text-dim">{place}</span><TeamLogo team={team} size={34} /><span className="hidden font-bold sm:block">{team.name}</span>
        <span className="relative block h-7" aria-hidden><span className="absolute inset-y-[45%] w-full rounded bg-raised" /><span className="grow absolute top-1/4 h-1/2 rounded-full" style={{ left: at(t.lo), width: `${((t.hi - t.lo) / 62) * 100}%`, background: c, opacity: 0.55 }} /><span className="absolute top-0.5 h-6 w-1 rounded bg-white" style={{ left: at(t.wins) }} /></span>
        <span className="text-right text-lg font-extrabold">{Math.round(t.wins)}</span><span className="hidden text-right text-soft sm:block">{t.lo}–{t.hi}</span><span className="text-right font-semibold">{chance(t.playoffs)}</span>
      </button>
      {open && <div className="px-4 pt-1 pb-4">
        <p className="mb-2 text-[15px] text-soft">{team.name}: between {t.lo} and {t.hi} wins in 8 of 10 simulated seasons. Top six {chance(t.topSix)}, play-in {chance(t.playIn)}, title {chance(t.title)}.</p>
        <div className="flex h-24 items-end gap-px" role="img" aria-label={`Spread of simulated win totals for the ${team.name}`}>{t.dist.slice(8, 76).map((d, i) => <span key={i} title={`${i + 8} wins: ${pct(d, 1)}`} className="flex-1 rounded-t-sm" style={{ height: `${(d / peak) * 100}%`, background: c, opacity: i + 8 >= t.lo && i + 8 <= t.hi ? 1 : 0.4 }} />)}</div>
        <div className="num mt-1 flex justify-between text-[13px] text-dim"><span>8 wins</span><span>42</span><span>75</span></div></div>}
    </li>
  );
}

export function SeasonSim({ sim, teams, initial }: { sim: SimDoc; teams: Team[]; initial: SeasonResult }) {
  const by = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])), [teams]);
  const { result, progress, error, run } = useSeason(initial);
  const [sims, setSims] = useState(10_000);
  const [open, setOpen] = useState<number | null>(null);
  const [view, setView] = useState<"many" | "one">("many");
  const r = result!;
  const conf = (c: "East" | "West") => r.teams.filter((t) => by[t.id].conference === c).sort((a, b) => b.wins - a.wins);
  const one = (c: "East" | "West") => teams.filter((t) => t.conference === c).sort((a, b) => r.sample.wins[b.id] - r.sample.wins[a.id]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Go busy={progress !== null} onClick={() => void run(sim, sims)}>{progress !== null ? "Simulating…" : `Simulate ${sims.toLocaleString("en-US")} seasons`}</Go>
        <Runs value={sims} onChange={setSims} />
        <span className="ml-auto"><Segmented label="View" value={view} onChange={setView} options={[{ value: "many", label: "All seasons" }, { value: "one", label: "One season" }]} /></span>
      </div>
      <Progress value={progress} />
      {error && <p className="text-warn">The simulation could not start in this browser. The results below are from our standard run.</p>}
      {view === "many" ? (
        <>
          <p className="text-[15px] text-dim" aria-live="polite">From {r.sims.toLocaleString("en-US")} simulated seasons. The white tick is the average win total, the bar covers 8 of 10 outcomes, and the last column is the chance of making the playoffs. Tap a team for its full spread.</p>
          <div className="grid gap-4 lg:grid-cols-2">{(["East", "West"] as const).map((c) => (
            <Panel key={c} className="overflow-hidden"><div className="num flex items-center justify-between px-4 pt-4 pb-2"><h2>{c}</h2><span className="text-[14px] text-dim">Wins and playoffs</span></div>
              <ol>{conf(c).map((t, i) => <Row key={t.id} t={t} team={by[t.id]} place={i + 1} open={open === t.id} onOpen={() => setOpen(open === t.id ? null : t.id)} />)}</ol></Panel>))}</div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[15px] text-dim">One full season out of the pile, luck included. No forecast, just one way it could go.</p><Quiet disabled={progress !== null} onClick={() => void run(sim, 1000)}>Show another season</Quiet></div>
          <div className="grid gap-4 lg:grid-cols-2">{(["East", "West"] as const).map((c) => (
            <Panel key={c} className="p-4"><h2 className="mb-2">{c}</h2><ol className="num grid grid-cols-1 gap-x-6 sm:grid-cols-2">{one(c).map((t, i) => <li key={t.id} className={`flex items-center gap-3 py-1 ${i >= 10 ? "opacity-55" : ""}`}><span className="w-5 text-right text-dim">{i + 1}</span><TeamLogo team={t} size={28} /><span className="flex-1 font-bold">{t.name}</span><span className="font-semibold">{r.sample.wins[t.id]}-{r.sample.losses[t.id]}</span></li>)}</ol></Panel>))}</div>
          <BracketView bracket={r.sample.bracket} teams={by} />
        </>
      )}
    </div>
  );
}
