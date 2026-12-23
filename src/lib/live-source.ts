import { nextPoll, parseScoreboard, shareMs } from "./live.ts";
import type { LiveDoc } from "./types.ts";

const URL_BASE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";
const KEEP_MS = 10 * 60_000, RETRY_MS = 3_000;
interface Slot { doc: LiveDoc | null; at: number; share: number; failedAt: number; busy: Promise<LiveDoc> | null }

/**
 * One shared copy of each day's scoreboard. Visitors who arrive together wait on the same request, and nobody
 * triggers another until the copy has run out. If the provider fails, the last real answer is passed on, marked
 * stale and still carrying its own time, for up to ten minutes.
 */
export function createSource(get: typeof fetch = fetch, now: () => number = Date.now) {
  const slots = new Map<string, Slot>();
  const load = async (date: string, slot: Slot): Promise<LiveDoc> => {
    try {
      const res = await get(`${URL_BASE}?dates=${date.replaceAll("-", "")}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(`upstream ${res.status}`);
      const body = await res.json();
      if (!Array.isArray((body as { events?: unknown })?.events)) throw new Error("upstream sent something that is not a scoreboard");
      const games = parseScoreboard(body), t = now(), age = Math.max(0, Number(res.headers.get("age")) || 0) * 1000, next = nextPoll(games, t);
      const doc = { asOf: new Date(t - age).toISOString(), stale: false, nextMs: next, games };
      if (!slot.doc || slot.doc.asOf <= doc.asOf) slot.doc = doc; // a slower cache upstream never takes scores backwards
      Object.assign(slot, { at: t, share: shareMs(next), failedAt: 0 });
      return slot.doc;
    } catch (e) {
      slot.failedAt = now();
      if (slot.doc && now() - Date.parse(slot.doc.asOf) < KEEP_MS) return { ...slot.doc, stale: true };
      throw e;
    } finally { slot.busy = null; }
  };
  return async (date: string): Promise<LiveDoc> => {
    let slot = slots.get(date);
    if (!slot) { if (slots.size > 30) slots.clear(); slots.set(date, (slot = { doc: null, at: -Infinity, share: 0, failedAt: 0, busy: null })); }
    if (slot.busy) return slot.busy;
    if (slot.failedAt && now() - slot.failedAt < RETRY_MS) { if (slot.doc) return { ...slot.doc, stale: true }; throw new Error("upstream failed moments ago"); }
    if (slot.doc && !slot.failedAt && now() - slot.at < slot.share) return slot.doc;
    return (slot.busy = load(date, slot));
  };
}
