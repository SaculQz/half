"use client";
import type { Bracket, Series } from "@/lib/sim/season";
import type { Team } from "@/lib/types";
import { deepColor } from "@/lib/color";
import { TeamLogo } from "../team-logo";

export interface Slot { team: number | null; seed?: number; wins?: number | null }
export interface Tie { a: Slot; b: Slot; winner: number | null; prob?: number | null }

export function TieCard({ tie, teams, onPick, wide = false }: { tie: Tie; teams: Record<number, Team>; onPick?: (id: number) => void; wide?: boolean }) {
  const line = (s: Slot, p: number | null | undefined) => {
    const t = s.team === null ? null : teams[s.team];
    const won = tie.winner !== null && tie.winner === s.team, lost = tie.winner !== null && !won;
    const body = <>{t ? <TeamLogo team={t} size={wide ? 40 : 24} /> : <span className="h-6 w-6 rounded-full bg-raised" />}<span className={`min-w-0 flex-1 truncate text-left font-bold ${wide ? "text-xl" : "text-[15px]"}`}>{s.seed !== undefined && <span className="mr-1 font-normal text-white/70">{s.seed}</span>}{t ? (wide ? t.name : t.abbr) : <span className="font-normal text-dim">{wide ? "To be decided" : "TBD"}</span>}</span>
      {p != null && t && s.wins == null && <span className="num text-[12px] text-white/75">{Math.round(p * 100)}%</span>}{s.wins != null && <span className={`score ${wide ? "text-3xl" : "text-xl"}`}>{s.wins}</span>}</>;
    const cls = `num flex w-full items-center gap-1.5 px-2 ${wide ? "py-3" : "py-1.5"} transition-opacity ${lost ? "opacity-40" : ""}`;
    const style = t ? { background: `linear-gradient(100deg, ${deepColor(t)}, color-mix(in oklab, ${deepColor(t)} ${won ? 80 : 25}%, var(--color-panel)))` } : undefined;
    return onPick && t && tie.a.team !== null && tie.b.team !== null ? <button type="button" aria-pressed={won} title={`Send the ${t.name} through`} onClick={() => onPick(t.id)} className={`${cls} hover:brightness-125`} style={style}>{body}</button> : <div className={cls} style={style}>{body}</div>;
  };
  return <div className={`overflow-hidden rounded-xl border ${tie.winner ? "border-white/25" : "border-line"} bg-panel`}>{line(tie.a, tie.prob)}<div className="h-px bg-night" />{line(tie.b, tie.prob == null ? null : 1 - tie.prob)}</div>;
}

const NAMES = ["First round", "Conference semifinals", "Conference finals"];
/** West on the left, East on the right, meeting in the middle. Phones get one conference after the other. */
export function BracketGrid({ west, east, finals, teams, onPick }: { west: Tie[][]; east: Tie[][]; finals: Tie; teams: Record<number, Team>; onPick?: (where: { side: "West" | "East" | "finals"; round: number; i: number }, id: number) => void }) {
  const col = (side: "West" | "East", rounds: Tie[][], r: number) => (
    <div key={`${side}${r}`} className="flex min-w-0 flex-col justify-around gap-3">{rounds[r].map((t, i) => <TieCard key={i} tie={t} teams={teams} onPick={onPick && ((id) => onPick({ side, round: r, i }, id))} />)}</div>);
  const final = (wide: boolean) => <TieCard wide={wide} tie={finals} teams={teams} onPick={onPick && ((id) => onPick({ side: "finals", round: 0, i: 0 }, id))} />;
  const champ = finals.winner !== null ? teams[finals.winner] : null;
  const crown = champ && <div className="mt-4 text-center"><TeamLogo team={champ} size={96} className="mx-auto" /><p className="mt-2 text-lg font-extrabold">{champ.name} win the title</p></div>;
  return (
    <>
      <div className="hidden min-h-[30rem] grid-cols-[1fr_1fr_1fr_1.350fr_1fr_1fr_1fr] gap-2 lg:grid">
        {[0, 1, 2].map((r) => col("West", west, r))}<div className="flex flex-col justify-center"><p className="mb-2 text-center text-lg font-extrabold">Finals</p>{final(true)}{crown}</div>{[2, 1, 0].map((r) => col("East", east, r))}
      </div>
      <div className="space-y-8 lg:hidden">
        {([["West", west], ["East", east]] as const).map(([side, rounds]) => <div key={side}><h2 className="mb-2">{side}</h2><div className="space-y-4">{rounds.map((ties, r) => <div key={r}><p className="mb-1.5 text-[14px] text-dim">{NAMES[r]}</p><div className="grid grid-cols-2 gap-2">{ties.map((t, i) => <TieCard key={i} tie={t} teams={teams} onPick={onPick && ((id) => onPick({ side, round: r, i }, id))} />)}</div></div>)}</div></div>)}
        <div><h2 className="mb-2">Finals</h2>{final(true)}{crown}</div>
      </div>
    </>
  );
}

const tie = (s: Series, seeds?: number[]): Tie => {
  const slot = (id: number, wins: number): Slot => ({ team: id, wins, seed: seeds ? seeds.indexOf(id) + 1 : undefined });
  return { a: slot(s.high, s.highWins), b: slot(s.low, s.lowWins), winner: s.winner };
};
export function BracketView({ bracket, teams }: { bracket: Bracket; teams: Record<number, Team> }) {
  return <BracketGrid teams={teams} west={bracket.West.rounds.map((r) => r.map((s) => tie(s, bracket.West.seeds)))} east={bracket.East.rounds.map((r) => r.map((s) => tie(s, bracket.East.seeds)))} finals={tie(bracket.finals)} />;
}
