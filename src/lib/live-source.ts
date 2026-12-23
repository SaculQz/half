import { nextPoll, parseScoreboard, shareMs } from "./live.ts";
import { parsePerformance, type FullBoard } from "./performance.ts";
import { fetchEspn, shared } from "./shared-source.ts";

const URL_BASE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";

/** Each day's scoreboard, one copy for everyone. */
export const createSource = (get: typeof fetch = fetch, now: () => number = Date.now) => shared<FullBoard>(async (date, t) => {
  const { body, asOf } = await fetchEspn(`${URL_BASE}?dates=${date.replaceAll("-", "")}`, get, t);
  if (!Array.isArray((body as { events?: unknown })?.events)) throw new Error("upstream sent something that is not a scoreboard");
  const games = parseScoreboard(body), nextMs = nextPoll(games, t);
  return { doc: { asOf, stale: false, nextMs, games, performance: parsePerformance(body) }, share: shareMs(nextMs) };
}, now);
