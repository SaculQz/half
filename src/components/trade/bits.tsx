"use client";
import type { Team } from "@/lib/types";
import type { CapRules, TradeCard } from "@/lib/trade/types";
import { money } from "@/lib/trade/share";
import { seasonLabel, signed } from "@/lib/format";
import { teamColor } from "@/lib/color";
import { Jersey } from "../gems/art";

export const POS: Record<string, string> = { G: "Guard", F: "Forward", C: "Center", PG: "Point guard", SG: "Shooting guard", SF: "Small forward", PF: "Power forward" };
export const payText = (p: TradeCard) => (p.twoWay ? "Two-way" : p.pay === null ? "Salary unknown" : money(p.pay));
export const impact = (p: TradeCard) => (p.s ? p.s.off + p.s.def : null);

export function PlayerTile({ p, team, on, onClick, action }: { p: TradeCard; team: Team; on: boolean; onClick: () => void; action: string }) {
  const net = impact(p);
  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-label={`${action} ${p.name}`}
      className={`group relative flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${on ? "border-blue bg-blue/20" : "border-line bg-night/50 hover:border-rule hover:bg-raised"}`}>
      <Jersey team={team} number={p.num} name={p.name} size={62} className="shrink-0 transition-transform group-hover:scale-105" />
      <span className="num min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2"><span className="truncate text-[17px] font-extrabold">{p.name}</span><span className={`shrink-0 font-bold ${p.pay === null && !p.twoWay ? "text-warn" : ""}`}>{payText(p)}</span></span>
        <span className="block truncate text-[14px] text-soft">{POS[p.pos] ?? p.pos}{p.age && `, ${p.age}`}{p.through && `, signed through ${seasonLabel(p.through)}`}</span>
        <span className="mt-1 flex justify-between gap-2 text-[14px]">{p.s ? <><span className="truncate">{p.s.ppg.toFixed(1)} pts, {p.s.rpg.toFixed(1)} reb, {p.s.apg.toFixed(1)} ast{p.s.last && <span className="text-dim"> last season</span>}</span><span className="shrink-0 font-bold" title="Points per 100 possessions he is worth, offense and defense together">{signed(net)}</span></> : <span className="text-dim">Too few minutes to rate</span>}</span>
      </span>
      {p.status && <span className={`absolute top-1.5 left-1.5 rounded px-1 text-[11px] font-bold ${p.status === "Out" ? "bg-loss text-white" : "bg-warn text-[#050817]"}`}>{p.status === "Day-To-Day" ? "DTD" : p.status}</span>}
      {on && <span aria-hidden className="absolute -top-2 -right-2 grid h-7 w-7 place-items-center rounded-full bg-blue font-extrabold text-[#050817]">✓</span>}
    </button>
  );
}

/** Known payroll against the lines that matter, before and after. */
export function PayrollBar({ team, before, after, rules, unknown }: { team: Team; before: number; after: number; rules: CapRules; unknown: number }) {
  const top = Math.max(240e6, after * 1.04, before * 1.04), low = 100e6, x = (v: number) => `${Math.max(0, Math.min(100, ((v - low) / (top - low)) * 100))}%`;
  const lines = [["Cap", rules.cap], ["Tax", rules.tax], ["1st apron", rules.apron1], ["2nd apron", rules.apron2]] as const;
  return (
    <div>
      <div className="num flex items-baseline justify-between gap-3 text-[15px]"><span className="text-soft">Known payroll</span><span><span className="text-dim">{money(before)} to </span><b className="text-lg">{money(after)}</b></span></div>
      <div className="relative mt-2 h-4 rounded-full bg-night/80" role="img" aria-label={`Payroll goes from ${money(before)} to ${money(after)}. The first apron is ${money(rules.apron1)}.`}>
        <div className="grow absolute inset-y-0 left-0 rounded-full" style={{ width: x(after), background: teamColor(team) }} />
        <span className="absolute -inset-y-1 w-0.5 bg-white" style={{ left: x(before) }} />
        {lines.map(([n, v]) => <span key={n} className="absolute -bottom-1.5 h-7 border-l-2 border-dashed border-white/60" style={{ left: x(v) }} />)}
      </div>
      <div className="relative mt-2 h-[3.200rem] text-[12px] text-dim">{lines.map(([n, v], i) => <span key={n} className="num absolute -translate-x-1/2 text-center leading-tight whitespace-nowrap" style={{ left: x(v), top: [0, 16, 0, 32][i] }}>{n} {Math.round(v / 1e6)}</span>)}</div>
      {unknown > 0 && <p className="text-[14px] text-warn">Leaves out {unknown === 1 ? "one player" : `${unknown} players`} whose salary we do not have.</p>}
    </div>
  );
}
