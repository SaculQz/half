"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CATS, INFO, isCustom, LEVELS, newSeed, roundId } from "@/lib/play/rounds";
import { MODES, type DailyMode, type Level, type Options } from "@/lib/play/types";
import type { Team } from "@/lib/types";
import { useMe } from "../me";
import { GoldPro, ProLock } from "./lock";
import { TeamLogo } from "../team-logo";
import { Segmented } from "../ui";
import { GameArt } from "./art";

export function Practice({ teams }: { teams: Team[] }) {
  const router = useRouter(), { me, ready } = useMe();
  const [mode, setMode] = useState<DailyMode>("trivia");
  const [o, setO] = useState<Options>({});
  const can = { cat: mode === "trivia", level: mode !== "grid" && mode !== "duel", team: mode !== "duel" };
  const use: Options = { ...(can.cat && o.cat && { cat: o.cat }), ...(can.level && o.level && { level: o.level }), ...(can.team && o.team && { team: o.team }) };
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" role="group" aria-label="Game">{MODES.map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`rounded-2xl p-3 text-center font-extrabold transition-transform hover:scale-[1.03] ${mode === m ? "ring-4 ring-white" : "opacity-75"}`} style={{ background: `linear-gradient(165deg, color-mix(in oklab, ${INFO[m].color} 50%, ${INFO[m].deep}), ${INFO[m].deep})` }}><GameArt mode={m} className="h-20 w-full" />{INFO[m].name.replace("Daily ", "")}</button>)}</div>
      {(can.cat || can.level || can.team) && <>{ready && !me.games ? <ProLock title="Quiz builder" preview="cards">Choose the team, the category and how hard it gets, for any game that allows it.</ProLock> : <div className="space-y-6 rounded-3xl border border-line bg-panel p-5 sm:p-6">
        <p className="text-lg font-bold">Make it your own <GoldPro /></p>
        {can.cat && <div><p className="mb-2 text-soft">Category</p><Segmented label="Category" value={o.cat ?? ""} onChange={(cat) => setO({ ...o, cat: cat || undefined })} options={[{ value: "", label: "Mixed" }, ...CATS.map((c) => ({ value: c as string, label: c as string }))]} /></div>}
        {can.level && <div><p className="mb-2 text-soft">Difficulty</p><Segmented label="Difficulty" value={o.level ?? ""} onChange={(l) => setO({ ...o, level: (l || undefined) as Level | undefined })} options={[{ value: "", label: "Mixed" }, ...LEVELS.map((l) => ({ value: l as string, label: l[0].toUpperCase() + l.slice(1) }))]} /></div>}
        {can.team && <div><p className="mb-2 text-soft">Team{o.team ? `: ${teams.find((t) => t.id === o.team)?.fullName}` : ": any"}</p><div className="flex flex-wrap gap-1">{[...teams].sort((a, b) => a.abbr.localeCompare(b.abbr)).map((t) => <button key={t.id} type="button" title={t.fullName} aria-label={t.fullName} aria-pressed={o.team === t.id} onClick={() => setO({ ...o, team: o.team === t.id ? undefined : t.id })} className={`rounded-xl p-1.5 hover:bg-raised ${o.team === t.id ? "bg-white/25 ring-2 ring-white" : ""}`}><TeamLogo team={t} size={38} /></button>)}</div></div>}
      </div>}</>}
      <button type="button" onClick={() => router.push(`/play/${mode}?r=${roundId(newSeed(), me.games && isCustom(use) ? use : {})}`)} className="rounded-full px-8 py-4 text-xl font-extrabold text-[#0a0d20] transition-transform hover:scale-105 active:scale-95" style={{ background: INFO[mode].color }}>Start practice</button>
      <p className="max-w-2xl text-[15px] text-dim">Practice earns a little XP (up to 50 a day) and never affects streaks or leaderboards.{!me.games && ` Free accounts get ${me.limits.practice} practice rounds a day.`}</p>
    </div>
  );
}
