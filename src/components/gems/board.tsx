"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CATEGORIES, filterGems, type GemCard, type GemFilter } from "@/lib/gems";
import type { Team } from "@/lib/types";
import { deepColor, teamColor } from "@/lib/color";
import { signed } from "@/lib/format";
import { TeamLogo } from "../team-logo";
import { useMe } from "../me";
import { GemScore, Jersey, Spark } from "./art";
import { Compare } from "./compare";

const START: GemFilter = { category: "all", team: 0, pos: "", age: "", minutes: "", sort: "score" };
const PAGE = 6;
/** Which finding makes the best headline when a player has several. */
const TELLING = ["hot", "defender", "efficient", "breakout", "rookie", "underrated", "bench"] as const;

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="min-w-0 flex-1 basis-36 text-[14px] text-dim">{label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 block w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-[16px] font-semibold text-ink">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

const line = (p: GemCard, c: GemFilter["category"]) => (c !== "all" && p.lines[c]) || p.lines[TELLING.find((t) => p.tags.includes(t))!] || `${p.ppg} points, ${p.rpg} rebounds and ${p.apg} assists in ${Math.round(p.mpg)} minutes`;

function Lead({ p, team, category }: { p: GemCard; team: Team; category: GemFilter["category"] }) {
  return (
    <Link href={`/gems/${p.id}`} className="card relative block overflow-hidden rounded-3xl border border-white/12 p-5 sm:p-8" style={{ ["--a" as string]: teamColor(team), ["--h" as string]: "#4b8bff", background: `radial-gradient(38rem 22rem at 82% 20%, ${deepColor(team)}, transparent), linear-gradient(120deg,#171b3d,#0c0f24)` }}>
      <TeamLogo team={team} size={420} ghost className="absolute -right-16 -bottom-28 max-w-none opacity-15" />
      <div className="relative flex flex-wrap items-center gap-x-10 gap-y-6 sm:flex-nowrap">
        <Jersey team={team} number={p.jersey} name={p.name} size={190} className="mx-auto shrink-0 drop-shadow-2xl max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[15px] text-soft max-sm:pr-20"><TeamLogo team={team} size={26} />{team.fullName}</p>
          <h2 className="mt-1 !text-3xl max-sm:pr-24 sm:!text-5xl">{p.name}</h2>
          <p className="mt-3 max-w-xl text-lg text-soft">{line(p, category)}.</p>
          <dl className="num mt-5 grid grid-cols-4 gap-x-3 sm:flex sm:gap-x-8">{([["Points", p.ppg], ["Rebounds", p.rpg], ["Assists", p.apg], ["Impact", signed(p.impact)]] as const).map(([k, v]) => <div key={k} className="flex flex-col-reverse"><dt className="text-[14px] text-dim">{k}</dt><dd className="score text-3xl">{typeof v === "number" ? v.toFixed(1) : v}</dd></div>)}</dl>
        </div>
        <div className="shrink-0 max-sm:absolute max-sm:-top-1 max-sm:right-0"><span className="max-sm:hidden"><GemScore score={p.score} size={168} id={`lead${p.id}`} /></span><span className="sm:hidden"><GemScore score={p.score} size={92} id={`leadm${p.id}`} /></span></div>
      </div>
    </Link>
  );
}

function Card({ p, team, category, picked, onPick, full }: { p: GemCard; team: Team; category: GemFilter["category"]; picked: boolean; onPick: () => void; full: boolean }) {
  const c = teamColor(team);
  return (
    <article className="card relative flex flex-col overflow-hidden rounded-2xl border border-line bg-panel" style={{ ["--a" as string]: c, ["--h" as string]: c }}>
      <Link href={`/gems/${p.id}`} className="flex flex-1 flex-col">
        <div className="relative flex items-end gap-3 overflow-hidden px-4 pt-4" style={{ background: `linear-gradient(115deg, ${deepColor(team)}, var(--color-panel) 78%)` }}>
          <Jersey team={team} number={p.jersey} name={p.name} size={76} className="-mb-3 shrink-0" />
          <div className="min-w-0 flex-1 pb-3"><h3 className="text-xl leading-tight font-extrabold [font-stretch:112%]">{p.name}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-[14px] text-white/85"><TeamLogo team={team} size={20} />{team.abbr}, {p.pos}{p.age !== null && `, age ${p.age}`}</p></div>
          <div className="pb-2"><GemScore score={p.score} size={64} id={p.id} /></div>
        </div>
        <div className="flex flex-1 flex-col gap-3 p-4">
          <p className="flex-1 text-[15px] text-soft">{line(p, category)}</p>
          <div><Spark data={p.spark} color={c} /><p className="mt-1 text-[13px] text-dim">Game Score, five-game average</p></div>
          <dl className="num grid grid-cols-4 gap-1 text-center">{([["PTS", p.ppg], ["REB", p.rpg], ["AST", p.apg], ["MIN", Math.round(p.mpg)]] as const).map(([k, v]) => <div key={k} className="rounded-lg bg-raised py-1.5"><dd className="text-lg leading-none font-extrabold">{k === "MIN" ? v : v.toFixed(1)}</dd><dt className="mt-1 text-[12px] text-dim">{k}</dt></div>)}</dl>
        </div>
      </Link>
      <button type="button" aria-pressed={picked} disabled={full && !picked} onClick={onPick} className={`border-t border-line py-2.5 text-[15px] font-semibold ${picked ? "bg-blue text-[#050817]" : "text-soft hover:bg-raised hover:text-ink disabled:opacity-40"}`}>{picked ? "Added to comparison" : "Compare"}</button>
    </article>
  );
}

export function GemsBoard({ players, teams }: { players: GemCard[]; teams: Team[] }) {
  const [f, setF] = useState(START);
  const [shown, setShown] = useState(PAGE);
  const { me } = useMe();
  const [picks, setPicks] = useState<number[]>([]);
  useEffect(() => { const x = new URLSearchParams(location.search).get("compare")?.split(",").map(Number).filter((id) => players.some((p) => p.id === id)); if (x?.length) setPicks(x.slice(0, 3)); }, [players]);
  const by = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])), [teams]);
  const list = useMemo(() => filterGems(players, f), [players, f]);
  const set = (x: Partial<GemFilter>) => { setF((o) => ({ ...o, ...x })); setShown(PAGE); };
  const count = (c: GemFilter["category"]) => filterGems(players, { ...f, category: c }).length;
  const cat = CATEGORIES.find((c) => c.key === f.category);
  const [filters, setFilters] = useState(false), on = Number(f.team > 0) + Number(f.pos !== "") + Number(f.age !== "") + Number(f.minutes !== "") + Number(f.sort !== "score");
  const changed = f.team || f.pos || f.age || f.minutes;
  return (
    <div className="space-y-6">
      <div className="rail -mx-4 flex gap-2 px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Discovery category">
        {[{ key: "all" as const, label: "All gems" }, ...CATEGORIES].map((c) => (
          <button key={c.key} type="button" aria-pressed={f.category === c.key} onClick={() => set({ category: c.key })}
            className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold transition-colors ${f.category === c.key ? "bg-gradient-to-r from-blue to-violet text-[#050817]" : "bg-panel text-soft ring-1 ring-line hover:text-ink"}`}>{c.label} <span className="num opacity-75">{count(c.key)}</span></button>))}
      </div>
      <button type="button" aria-expanded={filters} onClick={() => setFilters(!filters)} className="flex w-full items-center justify-between rounded-2xl border border-line bg-panel px-4 py-3 font-bold sm:hidden"><span>Filter and sort{on > 0 && <span className="num ml-2 rounded-full bg-blue px-2 py-0.5 text-[13px] text-[#050817]">{on}</span>}</span><span aria-hidden className={`text-xl text-dim transition-transform ${filters ? "-rotate-90" : "rotate-90"}`}>›</span></button>
      <div className={`flex-wrap items-end gap-3 sm:flex ${filters ? "flex" : "hidden"}`}>
        <Pick label="Team" value={String(f.team)} onChange={(v) => set({ team: Number(v) })} options={[["0", "All teams"], ...[...teams].sort((a, b) => a.fullName.localeCompare(b.fullName)).map((t) => [String(t.id), t.fullName] as [string, string])]} />
        <Pick label="Position" value={f.pos} onChange={(pos) => set({ pos })} options={[["", "Any"], ["G", "Guards"], ["F", "Forwards"], ["C", "Centers"]]} />
        <Pick label="Age" value={f.age} onChange={(age) => set({ age })} options={[["", "Any"], ["22", "22 and under"], ["25", "25 and under"], ["26", "26 to 29"], ["30", "30 and over"]]} />
        <Pick label="Minutes a game" value={f.minutes} onChange={(minutes) => set({ minutes })} options={[["", "Any"], ["15", "Under 15"], ["24", "15 to 24"], ["48", "24 and up"]]} />
        <Pick label="Sort by" value={f.sort} onChange={(sort) => set({ sort })} options={[["score", "Gem Score"], ["impact", "Impact"], ["form", "Recent form"], ["young", "Youngest"]]} />
      </div>
      <p className="text-[15px] text-dim" aria-live="polite">{cat ? `${cat.blurb}. ` : ""}{list.length} player{list.length === 1 ? "" : "s"}.{changed ? <> <button type="button" className="link" onClick={() => setF({ ...START, category: f.category })}>Clear filters</button></> : null}</p>

      {picks.length > 0 && <Compare ids={picks} players={players} teams={by} onChange={setPicks} />}

      {list.length === 0 ? (
        <div className="rounded-2xl border border-line bg-panel px-5 py-8"><p className="text-lg font-bold">Nobody fits all of those filters right now</p><button type="button" className="link mt-2" onClick={() => setF(START)}>Show every gem</button></div>
      ) : (
        <>
          <Lead p={list[0]} team={by[list[0].team]} category={f.category} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.slice(1, shown + 1).map((p) => <Card key={p.id} p={p} team={by[p.team]} category={f.category} picked={picks.includes(p.id)} full={picks.length >= (me.pro ? 3 : 2)} onPick={() => setPicks((x) => (x.includes(p.id) ? x.filter((i) => i !== p.id) : [...x, p.id]))} />)}</div>
          {list.length > shown + 1 && <button type="button" onClick={() => setShown(shown + PAGE)} className="mx-auto block rounded-full bg-raised px-6 py-3 font-bold hover:bg-line">Show more</button>}
        </>
      )}
      {picks.length === 0 && <p className="text-[15px] text-dim">Tap Compare on two or three players to see them side by side.</p>}
    </div>
  );
}
