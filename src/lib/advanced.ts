import type { MatchPlayer, Metric, Team } from "./types.ts";
import { availabilityChange, type Player } from "./sim/lineup.ts";
import { phi } from "./sim/random.ts";
import type { TradePlayer } from "./trade/types.ts";

/** Points: how far single games land from their expected margin. */
const SPREAD = 13;
/** The z-score with this much probability below it. */
export function probit(p: number): number { let lo = -6, hi = 6; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }

export interface Phase { key: string; label: string; attack: number; value: number; rank: number; allowed: number; allowedRank: number; expected: number; league: number; unit: string; /** Good for the team with the ball. */ edge: number }
export interface Trend { team: number; label: string; season: number; last10: number; change: number; good: boolean; unit: string }
export interface Swing { id: number; name: string; team: number; out: boolean; /** Change in his own team's win chance if his status flips. */ change: number; points: number; minutes: number; impact: number }
export interface Advanced { phases: Phase[]; trends: Trend[]; swings: Swing[] }

const PAIRS = [["efg", "o_efg", "Shooting"], ["tov", "o_tov", "Ball security"], ["orb", "o_orb", "Offensive rebounds"], ["ftr", "o_ftr", "Free throws"]] as const;

/**
 * What each attack usually does against what each defense usually allows. The expected figure adds both teams'
 * distance from the league average, the standard way to combine an attack with a defense.
 */
export function phases(home: Team, away: Team, teams: Team[], metrics: Metric[]): Phase[] {
  const avg = (k: string) => { const v = teams.flatMap((t) => (t.values[k] == null ? [] : [t.values[k]!])); return v.reduce((a, b) => a + b, 0) / Math.max(1, v.length); };
  return [[away, home], [home, away]].flatMap(([a, d]) => PAIRS.flatMap(([mine, theirs, label]) => {
    const value = a.values[mine], allowed = d.values[theirs], m = metrics.find((x) => x.key === mine);
    if (value == null || allowed == null || !m) return [];
    const league = avg(mine), expected = value + allowed - avg(theirs), better = m.higherIsBetter === false ? -1 : 1;
    const spread = Math.sqrt(teams.reduce((s, t) => s + ((t.values[mine] ?? league) - league) ** 2, 0) / teams.length) || 1;
    return [{ key: mine, label, attack: a.id, value, rank: a.ranks[mine], allowed, allowedRank: d.ranks[theirs], expected, league, unit: m.unit, edge: Math.max(-3, Math.min(3, (better * (expected - league)) / spread)) }];
  }));
}

/** The three stats that have moved most in the last ten games, measured against how much teams differ from each other. */
export function trends(t: Team, teams: Team[], metrics: Metric[]): Trend[] {
  return ["ortg", "drtg", "efg", "o_efg", "tov", "orb", "tpp"].flatMap((k) => {
    const m = metrics.find((x) => x.key === k), season = t.values[k], last10 = t.last10?.[k];
    if (!m || season == null || last10 == null) return [];
    const v = teams.map((x) => x.values[k] ?? season), mean = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / v.length) || 1;
    const change = last10 - season;
    return [{ team: t.id, label: m.label, season, last10, change, good: change > 0 === (m.higherIsBetter !== false), unit: m.unit, size: Math.abs(change) / sd }];
  }).sort((a, b) => b.size - a.size).slice(0, 3).map(({ size: _, ...x }) => x);
}

/** The players who matter most to one side, by our ratings: how its chance of winning would move if one who is expected
 * to play sat out, or one who is out came back. Players whose rating says the team is no worse without them are left off. */
export function swings(team: number, listed: MatchPlayer[], roster: TradePlayer[], games: number, chance: number): Swing[] {
  const pool: Player[] = roster.flatMap((p) => (p.s ? [{ id: p.id, name: p.name, team, pos: p.pos, inches: p.inches, gp: p.s.gp, mpg: p.s.mpg, ppg: p.s.ppg, rpg: p.s.rpg, apg: p.s.apg, ts: p.s.ts, usage: p.s.usage, off: p.s.off, def: p.s.def }] : []));
  const prob = new Map(listed.map((p) => [p.id, p.playProb]));
  // Someone missing from tonight's list is not in the rotation; the rest play if they are more likely to than not.
  const active = new Set(pool.filter((p) => (prob.get(p.id) ?? 0) >= 0.5).map((p) => p.id));
  if (active.size < 7) return [];
  const now = availabilityChange(pool, active, games).points, z = probit(Math.min(0.99, Math.max(0.01, chance)));
  return pool.filter((p) => prob.has(p.id) && p.mpg >= 15).map((p) => {
    const flip = new Set(active), out = !active.has(p.id);
    if (out) flip.add(p.id); else flip.delete(p.id);
    const points = availabilityChange(pool, flip, games).points - now;
    return { id: p.id, name: p.name, team, out, points, change: phi(z + points / SPREAD) - chance, minutes: p.mpg, impact: p.off + p.def };
  }).filter((s) => (s.out ? s.change : -s.change) >= 0.005).sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 5);
}
