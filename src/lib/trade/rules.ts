import { money } from "./share.ts";
import type { CapRules, Check, Money, RuleReport, TeamRules, Trade, TradeDoc, TradePlayer, Verdict } from "./types.ts";

/** Money owed to waived players is not in our totals, so a team this close to a line may already be over it. */
export const BLIND = 10_000_000;
/** Published figures are rounded to $0.1M. */
const ROUNDING = 50_000;
const DAY = 86_400_000;

const addMonths = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d; };
const nice = (d: Date) => new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(d);
const names = (ps: TradePlayer[]) => ps.map((p) => p.name).join(ps.length === 2 ? " and " : ", ");

/** The most a team over the cap, but under the first apron, can take back for this much outgoing salary. */
export const matchLimit = (out: number, r: CapRules) => (out <= 0 ? 0 : Math.max(Math.min(2 * out + r.cushion, out + r.expanded), 1.25 * out + r.cushion));

/** Can every incoming salary be covered by one outgoing salary at a time, without adding outgoing salaries together? */
export function fitsWithoutCombining(outs: number[], ins: number[], slack = 0): boolean {
  const left = [...outs].sort((a, b) => b - a), todo = [...ins].sort((a, b) => b - a);
  const go = (i: number): boolean => {
    if (i === todo.length) return true;
    const tried = new Set<number>();
    for (let k = 0; k < left.length; k++) {
      if (left[k] + slack < todo[i] || tried.has(left[k])) continue;
      tried.add(left[k]);
      left[k] -= todo[i];
      if (go(i + 1)) return true;
      left[k] += todo[i];
    }
    return false;
  };
  return go(0);
}

function teamRules(team: number, trade: Trade, doc: TradeDoc, r: CapRules, by: Map<number, TradePlayer>, now: Date): TeamRules {
  const checks: Check[] = [];
  const say = (state: Check["state"], text: string) => { checks.push({ state, text }); };
  const outs = trade.moves.map((m) => by.get(m.id)!).filter((p) => p.team === team);
  const ins = trade.moves.filter((m) => m.to === team).map((m) => by.get(m.id)!);
  if (!outs.length || !ins.length) { say("unsure", outs.length ? "Gets nothing back. Every team has to receive something, and draft picks are not covered here." : "Sends nothing out. Add a player going the other way."); return { team, checks, money: null }; }

  const roster = doc.players.filter((p) => p.team === team && !p.twoWay);
  const unknown = roster.filter((p) => p.pay === null).length;
  const before = roster.reduce((s, p) => s + (p.pay ?? 0), 0);
  const paid = [...outs, ...ins].filter((p) => !p.twoWay), missing = paid.filter((p) => p.pay === null);
  const outPay = (p: TradePlayer) => (p.twoWay ? 0 : p.out ?? p.pay ?? 0), inPay = (p: TradePlayer) => (p.twoWay ? 0 : r.notes.incoming[p.name] ?? p.in ?? p.pay ?? 0);
  const out = outs.reduce((s, p) => s + outPay(p), 0), inn = ins.reduce((s, p) => s + inPay(p), 0);
  const after = before - outs.reduce((s, p) => s + (p.twoWay ? 0 : p.pay ?? 0), 0) + ins.reduce((s, p) => s + (p.twoWay ? 0 : p.pay ?? 0), 0);
  const blind = BLIND + unknown * 0.35 * r.cap;                 // 35% of the cap is the most one player can start at
  // The most its payroll could really be. A team hard-capped at the first apron is known to be under it today.
  const ceiling = Math.min(after + blind, r.hardCaps.first.includes(team) ? r.apron1 + after - before : Infinity);
  const slack = ROUNDING * paid.filter((p) => p.src === "published").length + 1;
  const tier: Money["tier"] = before > r.apron2 ? "apron2" : before > r.apron1 ? "apron1" : before > r.cap ? "over" : "room";
  const cash: Money = { out, in: inn, before, after, unknown, limit: null, tier };

  // ---- salary matching
  if (missing.length) say("unsure", `No reliable salary for ${names(missing)}, so the salaries cannot be matched.`);
  else {
    const limit = matchLimit(out, r), more = inn > out + slack, about = Math.abs(inn - out) <= slack && inn > out;
    const overFirst = after > r.apron1, nearFirst = !overFirst && ceiling > r.apron1;
    cash.limit = overFirst ? out : limit;
    if (!more) say(about ? "unsure" : "ok", about ? "Takes back almost exactly what it sends. The figures are rounded, so this could fall either side of the line." : `Takes back ${money(inn)} for ${money(out)}, which is no more than it sends.`);
    else if (r.cap - (before - out) + slack >= inn && before - out < r.cap) say("unsure", `Takes back ${money(inn)} for ${money(out)}. It may have cap room for that, but money owed to former players and free agents is not in our numbers.`);
    else {
      const top = overFirst ? out : limit;
      if (inn <= top - slack) nearFirst ? say("unsure", `Takes back ${money(inn)} for ${money(out)}. That fits only if its payroll stays under the ${money(r.apron1)} first apron, and we cannot see enough of its books to be sure.`) : say("ok", `Takes back ${money(inn)} for ${money(out)}. The limit is ${money(limit)}.`);
      else if (inn <= top + slack) say("unsure", `Takes back ${money(inn)}, within rounding of its ${money(top)} limit.`);
      else {
        const big = r.exceptions.amount[team];
        const covered = big !== undefined && ins.some((p) => inPay(p) <= big + r.cushion && inn - inPay(p) <= top);
        if (covered) say("unsure", `Takes back ${money(inn)}, over its ${money(top)} limit. The ${money(big)} trade exception it had in December might cover a player, if it is still there and its hard cap allows it.`);
        else say("bad", overFirst ? `Takes back ${money(inn)} for ${money(out)}. Its payroll would be over the ${money(r.apron1)} first apron, and teams there cannot take back more than they send.` : `Takes back ${money(inn)} for ${money(out)}. The most it can take back is ${money(limit)}.`);
      }
    }

    // ---- combining salaries
    const pay = outs.map(outPay).filter(Boolean);
    if (pay.length > 1 && !fitsWithoutCombining(pay, ins.map(inPay).filter(Boolean), slack)) {
      if (after > r.apron2) say("bad", `Adds salaries together to match a bigger one. A team over the ${money(r.apron2)} second apron cannot do that.`);
      else if (ceiling > r.apron2) say("unsure", "Adds salaries together to match a bigger one, which is off limits above the second apron. We cannot see enough of its books to be sure it is below that.");
      const fresh = outs.filter((p) => p.how === "traded" && p.on && now.getTime() < addMonths(p.on, 2).getTime());
      if (fresh.length) say("unsure", `${names(fresh)} arrived in a trade less than two months ago, so his salary may not be added to another one yet.`);
    }
  }

  // ---- hard caps
  for (const [list, line, word] of [[r.hardCaps.first, r.apron1, "first"], [r.hardCaps.second, r.apron2, "second"]] as const) {
    if (!list.includes(team) || after <= before) continue;
    if (after > line) say("bad", `Hard-capped at the ${word} apron, ${money(line)}. This would take its payroll to at least ${money(after)}.`);
    else if (ceiling > line) say("unsure", `Hard-capped at the ${word} apron, ${money(line)}. This would take its payroll to at least ${money(after)}, and money we cannot see could push it over.`);
  }

  // ---- players who cannot move, or not yet
  for (const p of outs) {
    if (p.how === "signed" && p.on && p.on >= `${r.season - 1}-07-01`) {
      const open = new Date(Math.max(addMonths(p.on, 3).getTime(), Date.UTC(r.season - 1, 11, 15)));
      if (now < open) say("bad", `${p.name} signed on ${nice(new Date(`${p.on}T00:00:00Z`))} and cannot be traded until ${nice(open)}.`);
    }
    const note = r.notes.players[p.name];
    if (note) say("unsure", `${p.name} ${note}.`);
    else if (p.flags.includes("held")) say("unsure", `${p.name} was not among the players ESPN listed as free to be traded on ${nice(new Date(`${r.notes.asOf}T00:00:00Z`))}. A new contract or extension may be the reason.`);
    else if (p.flags.includes("restricted")) say("unsure", `${p.name} is marked as having a trade restriction.`);
    if (p.flags.includes("kicker")) say("unsure", `${p.name} has a trade bonus that may raise his salary.`);
  }

  // ---- roster size
  const size = roster.length - outs.filter((p) => !p.twoWay).length + ins.filter((p) => !p.twoWay).length;
  if (size > 15) say("note", `Would have ${size} players on standard contracts. The limit is 15, so it has to release ${size - 15}.`);
  else if (size < 14) say("note", `Would have ${size} players on standard contracts, and two weeks to get back to 14.`);
  return { team, checks, money: cash };
}

/**
 * Checks a trade against the main cap rules. It never says a trade is legal: only that it breaks a rule, that it
 * passes what can be checked here, or that something needed for the answer is unknown.
 */
export function checkRules(trade: Trade, doc: TradeDoc, now = new Date()): RuleReport {
  const by = new Map(doc.players.map((p) => [p.id, p]));
  const general: Check[] = [];
  if (!doc.rules) return { verdict: "unsure", teams: trade.teams.map((team) => ({ team, checks: [], money: null })), general: [{ state: "unsure", text: "This season's salary cap figures are not loaded yet." }] };
  const end = new Date(doc.rules.deadline);
  if (now > end) general.push({ state: "bad", text: "The trade deadline has passed. Teams can trade again after the season." });
  else if (end.getTime() - now.getTime() < 14 * DAY) general.push({ state: "note", text: `The trade deadline is ${nice(end)} at 3 p.m. ET.` });
  const teams = trade.teams.map((t) => teamRules(t, trade, doc, doc.rules!, by, now));
  const all = [...general, ...teams.flatMap((t) => t.checks)];
  const verdict: Verdict = all.some((c) => c.state === "bad") ? "breaks" : all.some((c) => c.state === "unsure") ? "unsure" : "passes";
  return { verdict, teams, general };
}
