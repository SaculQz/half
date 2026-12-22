"use client";
import { useEffect, useState } from "react";
import type { Action, Axis, Hint, View } from "@/lib/play/types";
import type { Team } from "@/lib/types";
import { deepColor } from "@/lib/color";
import { Jersey } from "../gems/art";
import { TeamLogo } from "../team-logo";
import { PlayerSearch } from "./search";

export type Teams = Record<number, Team>;
interface P { v: View; send: (a: Action) => Promise<View | null>; busy: boolean; teams: Teams; onDone: () => void }
const yr = (y: number) => `${String(y - 1).slice(2)}–${String(y).slice(2)}`;
const LETTER = ["A", "B", "C", "D"];

export function TriviaBoard({ v, send, busy, onDone }: P) {
  const t = v.trivia!;
  // Hold on the answered question until the player moves on.
  const [hold, setHold] = useState<number | null>(null);
  const shown = hold !== null ? t.past[hold] : null;
  const q = shown ?? t.question;
  const pick = async (i: number) => { const n = t.past.length; const r = await send(i); if (r) setHold(n); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest("input,select,textarea")) return; const i = "1234".indexOf(e.key); if (i >= 0 && hold === null && t.question && !busy) void pick(i); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });
  if (!q) return null;
  return (
    <div key={hold ?? t.index} className="flip-in">
      <p className="num text-[15px] text-white/75">{shown ? `Question ${hold! + 1}` : `Question ${t.index + 1}`}{v.mode === "trivia" && ` of ${t.total}`}{t.question && !shown && `, ${t.question.cat.toLowerCase()}`}</p>
      <h2 className="mt-2 max-w-3xl !text-2xl sm:!text-4xl">{q.q}</h2>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">{q.options.map((o, i) => {
        const right = shown && i === shown.answer, wrong = shown && i === shown.picked && !right;
        return <button key={o} type="button" disabled={busy || Boolean(shown)} onClick={() => void pick(i)} className={`flex min-h-16 items-center gap-4 rounded-2xl border-2 px-4 py-3 text-left text-lg font-bold transition-all ${right ? "pop border-good bg-win" : wrong ? "shake border-bad bg-loss" : shown ? "border-white/10 opacity-45" : "border-white/20 bg-night/50 hover:border-[var(--g)] hover:bg-night/80 active:scale-[.98]"}`}>
          <span className={`score grid h-9 w-9 shrink-0 place-items-center rounded-lg text-lg ${right || wrong ? "bg-white/25" : "bg-[var(--g)] text-[#0a0d20]"}`} aria-hidden>{right ? "✓" : wrong ? "✕" : LETTER[i]}</span>{o}</button>; })}</div>
      <div className="mt-5 min-h-24" aria-live="polite">{shown && <div className="flex flex-wrap items-center justify-between gap-4"><p className="max-w-2xl text-lg"><b>{shown.picked === shown.answer ? "Right. " : `It was ${shown.options[shown.answer]}. `}</b><span className="text-white/85">{shown.note}</span></p><button type="button" autoFocus onClick={() => (t.question ? setHold(null) : onDone())} className="rounded-full bg-[var(--g)] px-7 py-3 text-lg font-extrabold text-[#0a0d20] hover:scale-105">{t.question ? "Next question" : "See your result"}</button></div>}</div>
    </div>
  );
}
/** The result panel waits until the last answer has been read. */
export const holds = (v: View) => v.mode === "trivia" || v.mode === "survival" || v.mode === "duel";

const MATCH = { yes: "bg-win", near: "bg-[#9a6a00]", no: "bg-white/12" };
const Tile = ({ label, h }: { label: string; h: Hint }) => <span className={`num flex-1 rounded-lg px-2 py-1.5 text-center ${MATCH[h.match]}`}><span className="block text-[12px] text-white/80">{label}</span><span className="font-bold">{h.value}{h.dir && <span aria-label={h.dir === "up" ? ", he is higher" : ", he is lower"}> {h.dir === "up" ? "↑" : "↓"}</span>}</span></span>;
export function MysteryBoard({ v, send, busy, teams }: P) {
  const m = v.mystery!;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <ol className="space-y-2.5">{Array.from({ length: 6 }, (_, i) => { const c = m.clues[i]; return c ? (
        <li key={i} className="flip-in flex min-h-[4.250rem] items-center gap-4 rounded-2xl bg-night/60 px-4 py-3"><span className="score text-2xl text-[var(--g)]">{i + 1}</span><span className="min-w-0"><span className="block text-[14px] text-white/70">{c.label}</span>{c.teams ? <span className="mt-1 flex flex-wrap items-center gap-2">{c.teams.map((t) => <span key={t} className="flex items-center gap-1.5 font-bold"><TeamLogo team={teams[t]} size={28} />{teams[t].name}</span>)}</span> : <span className="num text-lg leading-snug font-bold">{c.value}</span>}</span></li>)
        : <li key={i} className="flex min-h-[3.250rem] items-center gap-4 rounded-2xl border-2 border-dashed border-white/15 px-4 text-white/45"><span className="score text-2xl">{i + 1}</span>Opens after guess {i}</li>; })}</ol>
      <div className="space-y-4">
        {!v.done && <><PlayerSearch autoFocus busy={busy} used={new Set(m.guesses.map((g) => g.id))} onPick={(id) => void send(id)} label="Who is it?" /><p className="num text-white/80">{m.left} guess{m.left === 1 ? "" : "es"} left</p></>}
        <ul className="space-y-2.5">{[...m.guesses].reverse().map((g, i) => <li key={g.id} className={`rounded-2xl p-3 ${g.right ? "pop bg-win" : `bg-night/60 ${i === 0 && !v.done ? "shake" : ""}`}`}><p className="mb-2 flex items-center justify-between gap-2 text-lg font-extrabold">{g.name}{g.right ? <span>✓</span> : g.shared.length > 0 && <span className="flex items-center gap-1 text-[13px] font-semibold text-white/80">Shared team {g.shared.map((t) => <TeamLogo key={t} team={teams[t]} size={22} />)}</span>}</p>{!g.right && <div className="flex gap-1.5 text-[15px]"><Tile label="Position" h={g.pos} /><Tile label="Height" h={g.height} /><Tile label="First season" h={g.debut} /></div>}</li>)}</ul>
        {m.guesses.length === 0 && <p className="text-white/70">After each guess, green means an exact match and amber means close. Arrows point toward the mystery player.</p>}
      </div>
    </div>
  );
}

const Head = ({ x, teams }: { x: Axis; teams: Teams }) => ("team" in x ? <span className="flex flex-col items-center gap-1"><TeamLogo team={teams[x.team]} size={56} className="max-sm:!h-10 max-sm:!w-10" /><span className="text-[13px] font-bold sm:text-[15px]">{teams[x.team].name}</span></span> : <span className="text-[13px] leading-tight font-bold text-balance sm:text-[16px]">{x.label}</span>);
export function GridBoard({ v, send, busy, teams }: P) {
  const g = v.grid!;
  const [cell, setCell] = useState<number | null>(null);
  const [miss, setMiss] = useState<{ cell: number; n: number } | null>(null);
  const label = (x: Axis) => ("team" in x ? teams[x.team].name : x.label);
  const pick = async (id: number) => { if (cell === null) return; const r = await send({ cell, id }); if (!r) return; if (r.grid!.cells[cell]) setCell(null); else setMiss({ cell, n: Date.now() }); };
  return (
    <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
      <div className="grid grid-cols-[4.250rem_1fr_1fr_1fr] gap-1.5 sm:grid-cols-[8rem_1fr_1fr_1fr] sm:gap-2.5">
        <span className="grid place-items-center text-center"><span><span className="score block text-4xl sm:text-5xl">{g.left}</span><span className="text-[13px] text-white/75">guesses left</span></span></span>
        {g.cols.map((c, i) => <span key={i} className="grid min-h-20 place-items-center text-center"><Head x={c} teams={teams} /></span>)}
        {g.rows.map((r, y) => [<span key={`r${y}`} className="grid place-items-center text-center"><Head x={r} teams={teams} /></span>, ...g.cols.map((c, x) => {
          const i = y * 3 + x, a = g.cells[i], ans = g.answers?.[i], on = cell === i && !v.done;
          return <button key={i} type="button" disabled={v.done || Boolean(a)} onClick={() => setCell(i)} aria-pressed={on} aria-label={`${label(r)} and ${label(c)}: ${a ? a.name : "empty"}`}
            className={`grid aspect-square min-w-0 place-items-center rounded-xl p-1 text-center transition-all sm:rounded-2xl ${a ? "pop bg-[var(--g)] text-[#04251f]" : on ? "bg-white/30 ring-4 ring-white" : v.done ? "bg-night/60" : "bg-night/55 hover:bg-white/20"}`}>
            <span key={miss?.cell === i ? miss.n : "s"} className={miss?.cell === i ? "shake" : ""}>{a ? <span className="text-[13px] leading-tight font-extrabold text-balance sm:text-lg">{a.name}</span> : ans ? <span className="text-[12px] leading-tight text-white/85 sm:text-[14px]"><b className="block">{ans.names[0]}</b><span className="text-white/65">{ans.count} possible</span></span> : <span className="text-3xl text-white/35">+</span>}</span></button>; })])}
      </div>
      <div className="space-y-4">
        {!v.done && (cell === null ? <p className="rounded-2xl bg-night/60 p-5 text-lg">Tap a square, then name a player who fits its row and its column.</p> : <><p className="text-lg"><b>{label(g.rows[Math.floor(cell / 3)])}</b> and <b>{label(g.cols[cell % 3])}</b></p><PlayerSearch key={cell} autoFocus busy={busy} used={new Set(g.cells.flatMap((c) => (c ? [c.id] : [])))} onPick={(id) => void pick(id)} /></>)}
        {g.misses.length > 0 && <div><p className="mb-2 text-white/75">Misses</p><ul className="flex flex-wrap gap-2">{g.misses.map((m, i) => <li key={i} className="rounded-full bg-loss/80 px-3 py-1 text-[15px] font-semibold">{m.name}</li>)}</ul></div>}
        <p className="text-[14px] text-white/70">Averages need at least 41 games in the season. A stat can have come with any team.</p>
      </div>
    </div>
  );
}

export function DuelBoard({ v, send, busy, onDone }: P) {
  const d = v.duel!;
  const [hold, setHold] = useState<number | null>(null);
  const shown = hold !== null ? d.past[hold] : null, p = shown ?? d.pair;
  const pick = async (i: 0 | 1) => { const n = d.past.length; const r = await send(i); if (r) { setHold(n); if (!r.done) setTimeout(() => setHold((h) => (h === n ? null : h)), 1500); } };
  if (!p) return null;
  const f = (x: number) => x.toLocaleString("en-US", { minimumFractionDigits: p.dec, maximumFractionDigits: p.dec });
  const side = (x: { name: string; year: number | null }, body: React.ReactNode, tint: string) => <div className="flex min-h-56 flex-col items-center justify-center rounded-3xl p-5 text-center sm:min-h-80" style={{ background: tint }}><h2 className="!text-2xl sm:!text-4xl">{x.name}</h2>{x.year && <p className="num mt-1 text-white/80">{yr(x.year)} season</p>}<div className="mt-4">{body}</div></div>;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xl font-extrabold first-letter:uppercase sm:text-2xl">{p.label}</p><p className="text-[15px] text-white/75">{p.scope}</p></div><p className="num text-right"><span className="score text-5xl">{d.streak}</span><span className="ml-2 text-white/75">in a row</span></p></div>
      <div key={hold ?? d.index} className="flip-in relative grid gap-3 md:grid-cols-2">
        {side(p.a, <span className="score text-6xl sm:text-7xl">{f(p.a.value)}</span>, "linear-gradient(160deg,#a3233a,#3d0d1c)")}
        <span className="score pointer-events-none absolute top-1/2 left-1/2 z-10 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-xl text-[#0a0d20]">vs</span>
        {side(p.b, shown ? <span className={`score block text-6xl sm:text-7xl ${shown.right ? "pop" : "shake"}`}><span className={shown.right ? "text-good" : "text-[#ffb3bd]"}>{f(p.b.value!)}</span></span>
          : <div className="flex gap-3">{([["Higher", 0], ["Lower", 1]] as const).map(([l, i]) => <button key={l} type="button" disabled={busy} onClick={() => void pick(i)} className="flex items-center gap-2 rounded-2xl bg-white px-5 py-4 text-xl font-extrabold text-[#0a0d20] transition-transform hover:scale-105 active:scale-95 disabled:opacity-60 sm:px-7"><span aria-hidden>{i ? "↓" : "↑"}</span>{l}</button>)}</div>, "linear-gradient(160deg,#22357e,#0f1537)")}
      </div>
      <div className="mt-4 min-h-14" aria-live="polite">{shown && <div className="flex items-center justify-between gap-3"><p className="text-lg font-bold">{shown.right ? "Right." : `Missed. ${shown.b.name} had ${f(shown.b.value!)}.`}</p>{v.done && <button type="button" autoFocus onClick={onDone} className="rounded-full bg-[var(--g)] px-7 py-3 text-lg font-extrabold text-[#0a0d20]">See your result</button>}</div>}</div>
    </div>
  );
}

function Path({ path, teams, small = false }: { path: [number, string, number, number, number][]; teams: Teams; small?: boolean }) {
  return <ol className={`flex flex-wrap ${small ? "gap-1.5" : "gap-2.5"}`}>{path.map(([t, n, a, b], i) => <li key={i} className={`flip-in flex items-center ${small ? "gap-1.5 rounded-lg px-2 py-1" : "gap-3 rounded-2xl px-4 py-3"}`} style={{ background: `linear-gradient(120deg, ${deepColor(teams[t])}, rgba(8,10,25,.75))`, animationDelay: `${i * 90}ms` }}>
    <TeamLogo team={n.endsWith(teams[t].name) ? teams[t] : { ...teams[t], logo: "", abbr: n.split(" ").map((x) => x[0]).join("").slice(0, 3).toUpperCase() }} size={small ? 22 : 44} />{!small && <span><span className="block leading-tight font-extrabold">{n}</span><span className="num text-[15px] text-white/80">{a === b ? yr(a) : `${yr(a)} to ${yr(b)}`}</span></span>}</li>)}</ol>;
}
export function CareerBoard({ v, send, busy, teams }: P) {
  const c = v.career!, last = c.past[c.past.length - 1];
  return (
    <div className="space-y-6">
      {last && !v.done && c.tries.length === 0 && c.hints.length === 0 && <p className={`w-fit rounded-xl px-4 py-2 font-bold ${last.right ? "pop bg-win" : "bg-loss"}`} aria-live="polite">{last.right ? `Yes, ${last.name}.` : `That was ${last.name}.`}</p>}
      {c.path && <><p className="num text-white/80">Player {c.index + 1} of {c.total}</p><Path key={c.index} path={c.path} teams={teams} />
        {c.hints.length > 0 && <ul className="grid gap-2.5 sm:grid-cols-2">{c.hints.map((h) => <li key={h.label} className="flip-in rounded-2xl bg-night/60 px-4 py-3"><span className="block text-[14px] text-white/70">{h.label}</span><span className="num text-lg font-bold">{h.value}</span></li>)}</ul>}
        <div className="grid items-start gap-3 sm:grid-cols-[1fr_auto]"><PlayerSearch key={c.index} autoFocus busy={busy} used={new Set(c.tries.map((t) => t.id))} onPick={(id) => void send(id)} label="Whose career is this?" /><button type="button" disabled={busy} onClick={() => void send(0)} className="rounded-2xl bg-white/15 px-5 py-4 text-lg font-bold hover:bg-white/25">{c.hints.length < 2 ? "Use a try for a hint" : "Give up on this one"}</button></div>
        <p className="num text-white/80">{3 - c.hints.length} {c.hints.length === 2 ? "try" : "tries"} left, worth {[20, 13, 7][c.hints.length]} points{c.tries.length > 0 && <>. Not {c.tries.map((t) => t.name).join(" or ")}</>}</p></>}
      {c.past.length > 0 && <ul className="space-y-2">{c.past.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-night/60 px-4 py-2.5"><span className={`font-extrabold ${p.right ? "text-good" : "text-bad"}`} aria-label={p.right ? "Right" : "Missed"}>{p.right ? "✓" : "✕"}</span><span className="min-w-40 font-bold">{p.name}</span><Path path={p.path} teams={teams} small /></li>)}</ul>}
    </div>
  );
}

const SPOT = { G: [[50, 84], [16, 62], [84, 62]], F: [[28, 30], [84, 62], [16, 62]], C: [[66, 20], [40, 16]] } as Record<string, number[][]>;
export function FiveBoard({ v, send, busy, teams }: P) {
  const f = v.five!, t = teams[f.team], taken = new Set<string>();
  const at = f.spots.map((s) => { const p = [...(SPOT[s.pos] ?? []), [50, 84], [16, 62], [84, 62], [28, 30], [66, 20]].find((x) => !taken.has(x.join())) ?? [50, 50]; taken.add(p.join()); return p; });
  const old = !f.teamName.endsWith(t.name), look = old ? { ...t, logo: "", abbr: f.teamName.split(" ").map((x) => x[0]).join("").slice(0, 3).toUpperCase() } : t;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <div className="relative aspect-[10/9] overflow-hidden rounded-3xl" style={{ background: `linear-gradient(165deg, ${deepColor(t)}, #11142c)` }}>
        <svg viewBox="0 0 100 90" className="absolute inset-0 h-full w-full" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth=".7" aria-hidden><rect x="33" y="0" width="34" height="36" /><circle cx="50" cy="36" r="12" /><path d="M7 0v12a47 47 0 0 0 86 0V0M42 6h16" /><circle cx="50" cy="8.500" r="2.300" /><path d="M35 90a15 15 0 0 1 30 0" /></svg>
        {f.spots.map((s, i) => <div key={i} className="absolute w-[34%] -translate-x-1/2 -translate-y-1/2 text-center" style={{ left: `${at[i][0]}%`, top: `${at[i][1]}%` }}>
          {s.player ? <div className={s.found ? "pop" : "opacity-60"}><Jersey team={t} number={null} name={s.player.name} size={72} className="mx-auto max-sm:h-14 max-sm:w-12" /><span className={`mt-0.5 inline-block rounded-md px-1.5 text-[14px] leading-snug font-extrabold ${s.found ? "bg-win" : "bg-loss"}`}>{s.player.name}</span></div>
            : <div className="mx-auto grid h-20 w-20 place-items-center rounded-full border-2 border-dashed border-white/50 bg-night/60 max-sm:h-16 max-sm:w-16"><span><span className="score block text-2xl">{s.pos}</span>{s.ppg !== null && <span className="num text-[13px] text-white/85">{s.ppg.toFixed(1)} ppg</span>}</span></div>}</div>)}
      </div>
      <div className="space-y-5">
        <div className="flex items-center gap-4"><TeamLogo team={look} size={72} /><div><h2 className="!text-2xl">{f.teamName}</h2><p className="text-lg text-white/85">{f.title}</p></div></div><p className="text-white/80">{f.detail}.</p>
        <p className="flex items-center gap-2" aria-label={`${f.strikes} wrong guesses left`}>{Array.from({ length: 5 }, (_, i) => <span key={i} aria-hidden className={`grid h-9 w-9 place-items-center rounded-full font-extrabold ${i < f.wrong.length ? "bg-loss" : "bg-white/12"}`}>{i < f.wrong.length ? "✕" : ""}</span>)}</p>
        {!v.done && <PlayerSearch autoFocus busy={busy} used={new Set([...f.wrong, ...f.spots.flatMap((s) => (s.player ? [s.player] : []))].map((x) => x.id))} onPick={(id) => void send(id)} label="Name a starter" />}
        {f.wrong.length > 0 && <ul className="flex flex-wrap gap-2">{f.wrong.map((w) => <li key={w.id} className="shake rounded-full bg-loss/80 px-3 py-1 text-[15px] font-semibold">{w.name}</li>)}</ul>}
      </div>
    </div>
  );
}
