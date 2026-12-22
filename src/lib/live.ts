import type { LiveGame } from "./types.ts";

const score = (s: unknown) => {
  const n = Number(s);
  return s === undefined || s === null || s === "" || Number.isNaN(n) ? null : n;
};

/** ESPN's scoreboard is undocumented, so anything unexpected is skipped rather than guessed at. */
export function parseScoreboard(doc: unknown): LiveGame[] {
  const events = (doc as { events?: unknown[] })?.events;
  if (!Array.isArray(events)) return [];
  return events.flatMap((e: any) => {
    const comp = e?.competitions?.[0];
    const state = e?.status?.type?.state;
    const home = comp?.competitors?.find((c: any) => c.homeAway === "home");
    const away = comp?.competitors?.find((c: any) => c.homeAway === "away");
    if (!home || !away || !["pre", "in", "post"].includes(state)) return [];
    const started = state !== "pre";
    return [{
      gameId: Number(e.id), state, detail: String(e.status.type.shortDetail ?? ""),
      homeScore: started ? score(home.score) : null, awayScore: started ? score(away.score) : null,
    }];
  });
}
