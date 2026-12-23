import type { Audit } from "@/lib/types";
import { day, pct, seasonLabel } from "@/lib/format";
import { Panel, Section } from "./ui";

const verdict = (r: { worse: number; range: [number, number] }) => (r.range[0] > 0 ? ["Our model is better", "text-good"] : r.range[1] < 0 ? ["Slightly better than ours", "text-warn"] : ["Too close to call", "text-soft"]);
/** The accuracy report. Every number comes from `python -m pipeline audit`. */
export function AuditReport({ a }: { a: Audit }) {
  const c = a.calibration, m = a.margin, h = a.home, gap = h.won !== null && h.said !== null ? h.said - h.won : 0;
  const size = c.range[0] > 1 ? "a little too cautious" : c.range[1] < 1 ? "a little too bold" : "about the right size";
  const facts: [string, string, string][] = [
    ["Winners picked", pct(a.accuracy, 1), `Allowing for luck, likely between ${pct(a.accuracyRange[0], 1)} and ${pct(a.accuracyRange[1], 1)}`],
    ["Picks that were wrong", pct(1 - a.accuracy), "Upsets are part of basketball, not a rare failure"],
    [`When it said ${pct(c.top.from)} or more`, pct(c.top.won, 1), `It averaged ${pct(c.top.said, 1)} on those ${c.top.n} games. The highest it gave was ${pct(c.highest)}`],
    ["Average margin miss", `${m.mae.toFixed(1)} pts`, `${pct(m.within5)} of games landed within 5 points, ${pct(m.within10)} within 10`],
  ];
  const table = (title: string, rows: Audit["rivals"]) => (
    <div><h3 className="mb-2 text-lg">{title}</h3><ul className="overflow-hidden rounded-2xl border border-line bg-panel">{rows.map((r) => { const [say, tone] = verdict(r); return (
      <li key={r.name} className="num border-t border-line p-4 first:border-0"><div className="flex items-baseline justify-between gap-4"><span className="font-bold">{r.name}</span><span className="shrink-0">{pct(r.accuracy, 1)} <span className="text-dim">/ {r.logLoss.toFixed(3)}</span></span></div><p className={`text-[15px] font-semibold ${tone}`}>{say} <span className="font-normal text-dim">by {Math.abs(r.worse).toFixed(4)} ({Math.abs(r.range[r.worse < 0 ? 1 : 0]).toFixed(4)} to {Math.abs(r.range[r.worse < 0 ? 0 : 1]).toFixed(4)})</span></p></li>); })}</ul></div>);
  return (
    <Section id="report" title="Accuracy report" note={`${a.n.toLocaleString("en-US")} games from ${seasonLabel(a.seasons[0])} to ${day(a.through)}, each forecast by a model that had only seen earlier seasons`}>
      <div className="space-y-8">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{facts.map(([k, v, note]) => <li key={k} className="num rounded-2xl border border-line bg-panel p-4"><p className="text-[15px] text-soft">{k}</p><p className="score mt-1 text-4xl">{v}</p><p className="mt-2 text-[14px] text-dim">{note}</p></li>)}</ul>
        <Panel className="p-5"><h3 className="text-lg">Are the percentages honest?</h3><p className="num mt-1 text-soft">Over {a.n.toLocaleString("en-US")} games the percentages were {size}. A score of 1.00 is perfect, and the model gets {c.slope.toFixed(2)}, give or take ({c.range[0].toFixed(2)} to {c.range[1].toFixed(2)}).</p></Panel>
        <div className="grid gap-6 lg:grid-cols-2">{table("Against simple methods", a.rivals)}{table("Its two halves on their own", a.parts)}</div>
        <p className="text-[14px] text-dim">Shown as winners picked, then log loss, which punishes confident misses. Lower log loss is better, and calling every game 50/50 scores 0.693. The range after each gap allows for luck. The model averages its two halves.{a.parts.some((r) => r.range[1] < 0) ? " One half alone has scored slightly better, but that was only seen after the fact, so it is not a fair reason to switch." : ""}</p>
        <div className="grid gap-6 lg:grid-cols-2">
          <div><h3 className="mb-2 text-lg">Where it does better and worse</h3><ul className="overflow-hidden rounded-2xl border border-line bg-panel">{a.groups.map((g) => <li key={g.name} className="num flex items-baseline justify-between gap-4 border-t border-line p-4 first:border-0"><span>{g.name} <span className="text-dim">{g.n.toLocaleString("en-US")} games</span></span><span className="shrink-0 font-bold">{pct(g.accuracy, 1)}</span></li>)}</ul></div>
          <div><h3 className="mb-2 text-lg">How good is the projected margin?</h3><ul className="overflow-hidden rounded-2xl border border-line bg-panel">{[{ name: "Our projection", mae: m.mae }, ...m.rivals].map((r) => <li key={r.name} className="num flex items-baseline justify-between gap-4 border-t border-line p-4 first:border-0"><span>{r.name}</span><span className="shrink-0 font-bold">{r.mae.toFixed(2)} off</span></li>)}</ul><p className="num mt-2 text-[14px] text-dim">Average miss in points. The margin explains about {pct(m.variance)} of what separates one result from another. The rest is not predictable from these numbers. The 8 in 10 range held {pct(m.covered80)} of the time.</p></div>
        </div>
        <div><h3 className="mb-2 text-lg">What it gets wrong or cannot see</h3><ul className="grid gap-3 md:grid-cols-2">{[
          ...(h.won !== null && h.se && Math.abs(gap) > 1.5 * h.se ? [`Home teams have won ${pct(h.won, 1)} of games this season and it expected ${pct(h.said, 1)}. It may be ${gap > 0 ? "over" : "under"}rating home court. A fix was tested, and it did not hold up on later seasons.`] : []),
          "Late news. Someone ruled out in the last hour, a minutes limit or a player resting is often missed.",
          "Live picks read ESPN’s injury list, but the tests used the league’s official reports. ESPN keeps no archive, so that difference cannot be tested.",
          "Trades and rookies take a few games to show up in the numbers.",
          "Defense away from the ball. Values come from box scores, with no player tracking or lineup-by-lineup data.",
          "Injury reports before December 2018 do not exist in our archive, so older training games carry none.",
        ].map((x) => <li key={x} className="rounded-2xl border border-line bg-panel p-4 text-soft">{x}</li>)}</ul></div>
        <p className="text-[14px] text-dim">Worked out {day(a.asOf)} for model {a.version}. It is repeated every week.</p>
      </div>
    </Section>);
}
