"use client";
import { INFO } from "@/lib/play/rounds";
import type { Deep } from "@/lib/play/deep";
import { BadgeArt, GameArt } from "../play/art";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], box = "rounded-3xl border border-line bg-panel p-5", n = (x: number | null) => (x === null ? "–" : x.toFixed(0));

export function DeepStats({ d }: { d: Deep }) {
  if (d.trend.length < 3) return <p className={`${box} text-soft`}>Finish three rounds to see how your scores are moving.</p>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className={box}><h3 className="font-bold">Last {d.trend.length} scores</h3><div className="mt-4 flex h-36 items-end gap-1" role="img" aria-label={`Recent scores, oldest first: ${d.trend.map((r) => r.score).join(", ")}`}>{d.trend.map((r, i) => <span key={i} title={`${INFO[r.mode].name}: ${r.score}`} className="flex-1 rounded-t" style={{ height: `${Math.max(3, r.score)}%`, background: INFO[r.mode].color }} />)}</div><p className="num mt-3 text-[15px] text-soft">Average {n(d.average)}. Last ten: {n(d.lately)}.{d.trivia.lately !== null && ` Trivia lately: ${Math.round(100 * d.trivia.lately)}% right.`}</p></div>
      <div className={box}><h3 className="font-bold">Dailies by day of the week</h3><ul className="num mt-3 space-y-1.5">{DAYS.map((k, i) => <li key={k} className="grid grid-cols-[6.500rem_1fr_2.500rem] items-center gap-3 text-[15px]"><span>{k}</span><span className="h-3 rounded-full bg-raised"><span className="block h-full rounded-full bg-gradient-to-r from-blue to-violet" style={{ width: `${d.weekdays[i] ?? 0}%` }} /></span><span className="text-right font-bold">{n(d.weekdays[i])}</span></li>)}</ul></div>
      <div className={`${box} overflow-x-auto lg:col-span-2`}><h3 className="font-bold">Game by game</h3><table className="num mt-2 min-w-[34rem] text-[15px]"><thead><tr>{["Game", "Played", "Best", "Average", "Last 5", "Dailies", "Practice"].map((h, i) => <th key={h} className={`py-2 ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead><tbody>{d.modes.map((m) => <tr key={m.mode} className="border-t border-line"><td className="flex items-center gap-3 py-2 font-bold"><GameArt mode={m.mode} className="h-7 w-11" />{INFO[m.mode].name}</td><td className="text-right">{m.played}</td><td className="text-right">{m.best}</td><td className="text-right">{n(m.average)}</td><td className="text-right font-bold">{n(m.lately)}</td><td className="text-right">{n(m.daily)}</td><td className="text-right">{n(m.practice)}</td></tr>)}</tbody></table></div>
    </div>
  );
}
export function DeepBadges({ d }: { d: Deep }) {
  return <div className={box}><h3 className="font-bold">Closest to earning</h3><ul className="num mt-3 grid gap-3 sm:grid-cols-2">{d.next.map((b) => <li key={b.key} className="flex items-center gap-4"><BadgeArt id={b.key} earned size={48} /><div className="min-w-0 flex-1"><p className="flex justify-between gap-3 font-bold"><span className="truncate">{b.name}</span><span className="shrink-0">{Math.floor((100 * b.have) / b.need)}%</span></p><div className="mt-1.5 h-2 rounded-full bg-night"><div className="grow h-full rounded-full bg-gradient-to-r from-[#ffe08a] to-[#e5a72c]" style={{ width: `${(100 * b.have) / b.need}%` }} /></div><p className="mt-1 text-[14px] text-dim">{b.need - b.have} to go{b.days !== null && b.days < 1000 && `, about ${b.days} day${b.days === 1 ? "" : "s"} at your pace`}</p></div></li>)}</ul></div>;
}
