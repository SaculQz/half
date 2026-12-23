import type { LiveGame, Phase } from "./types.ts";

const score = (s: unknown) => {
  const n = Number(s);
  return s === undefined || s === null || s === "" || Number.isNaN(n) ? null : n;
};
const PHASES: Record<string, Phase> = {
  STATUS_SCHEDULED: "scheduled", STATUS_IN_PROGRESS: "live", STATUS_HALFTIME: "halftime", STATUS_END_PERIOD: "endPeriod", STATUS_END_OF_PERIOD: "endPeriod",
  STATUS_DELAYED: "delayed", STATUS_RAIN_DELAY: "delayed", STATUS_SUSPENDED: "suspended", STATUS_FINAL: "final", STATUS_FULL_TIME: "final", STATUS_POSTPONED: "postponed", STATUS_CANCELED: "canceled",
};

/** ESPN's scoreboard is undocumented, so anything unexpected is skipped rather than guessed at. */
export function parseScoreboard(doc: unknown): LiveGame[] {
  const events = (doc as { events?: unknown[] })?.events;
  if (!Array.isArray(events)) return [];
  return events.flatMap((e: any): LiveGame[] => {
    const comp = e?.competitions?.[0], status = e?.status, raw = status?.type?.state;
    const home = comp?.competitors?.find((c: any) => c.homeAway === "home");
    const away = comp?.competitors?.find((c: any) => c.homeAway === "away");
    if (!home || !away || !["pre", "in", "post"].includes(raw)) return [];
    const named = PHASES[status.type.name];
    // A game only counts as final when the provider says it was completed.
    const phase: Phase = raw === "post" ? (named === "postponed" || named === "canceled" || named === "suspended" ? named : named === "final" || status.type.completed === true ? "final" : "other")
      : named && named !== "final" && !(raw === "in" && named === "scheduled") ? named : raw === "in" ? "live" : "scheduled";
    const state = phase === "final" ? "post" : phase === "postponed" || phase === "canceled" || raw === "post" ? "off" : (raw as "pre" | "in");
    const shown = state === "in" || state === "post";
    const line = (c: any): number[] => (Array.isArray(c.linescores) ? c.linescores.map((x: any) => Number(x?.value ?? x?.displayValue)).filter(Number.isFinite) : []);
    return [{
      gameId: Number(e.id), tip: typeof e.date === "string" ? e.date : null, phase, state,
      period: Number(status.period) || 0, clock: String(status.displayClock ?? ""), detail: String(status.type.shortDetail ?? ""),
      homeScore: shown ? score(home.score) : null, awayScore: shown ? score(away.score) : null,
      line: shown ? [line(away), line(home)] : [[], []],
    }];
  });
}

const quarter = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? "OT" : `${p - 4}OT`);
/** The provider's status in our words, or null before tip-off. */
export function statusText(g: LiveGame): string | null {
  switch (g.phase) {
    case "scheduled": return null;
    case "live": return g.period ? `${quarter(g.period)}${g.clock ? ` ${g.clock}` : ""}` : g.detail || "In progress";
    case "halftime": return "Halftime";
    case "endPeriod": return g.period ? `End of ${quarter(g.period)}` : g.detail;
    case "final": return g.period > 4 ? `Final/${quarter(g.period)}` : "Final";
    case "delayed": return "Delayed";
    case "suspended": return "Suspended";
    case "postponed": return "Postponed";
    case "canceled": return "Canceled";
    default: return g.detail || "No result";
  }
}

/** Each side's part of all the points scored so far. It describes the score. It is not a chance of winning. Null until someone scores. */
export function scoringShare(home: number | null, away: number | null): { home: number; away: number } | null {
  if (home === null || away === null || home + away <= 0) return null;
  const h = Math.round((1000 * home) / (home + away)) / 10;
  return { home: h, away: Math.round((100 - h) * 10) / 10 };
}

/** Between tip-off and the final buzzer, breaks included. */
export const isLive = (g?: LiveGame) => g !== undefined && (g.phase === "live" || g.phase === "halftime" || g.phase === "endPeriod");

export const LIVE_MS = 7_000;
const MIN = 60_000;
/** How long to wait before asking again: seconds during games, minutes before them, and never once all are over. */
export function nextPoll(games: LiveGame[], now: number): number | null {
  if (games.some(isLive)) return LIVE_MS;
  const waiting = games.filter((g) => g.state === "pre" || g.state === "in");
  if (!waiting.length) return null;
  const left = Math.min(...waiting.map((g) => (g.state === "in" ? 0 : (g.tip ? Date.parse(g.tip) : now) - now)));
  if (!Number.isFinite(left)) return MIN;
  if (left < -3 * 60 * MIN) return 5 * MIN; // should have started hours ago and nobody has said why
  return left < 5 * MIN ? 15_000 : Math.min(5 * MIN, left - 4 * MIN);
}
/** How long one answer may be shared between visitors. */
export const shareMs = (next: number | null) => (next === null ? 60_000 : next <= LIVE_MS ? 4_000 : next <= 15_000 ? 8_000 : 30_000);
