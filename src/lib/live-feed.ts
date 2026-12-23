import type { LiveDoc, LiveGame } from "./types.ts";

export interface FeedState { games: Record<number, LiveGame>; asOf: string | null; /** The last attempt did not bring fresh scores. */ failed: boolean }
export const EMPTY: FeedState = { games: {}, asOf: null, failed: false };
export interface Polled { asOf: string; stale: boolean; nextMs: number | null }
interface Day<S> { state: S; ears: Set<() => void>; timer: ReturnType<typeof setTimeout> | null; busy: boolean; errors: number; askedAt: number; next: number | null }
interface Deps<D> { get: (key: string) => Promise<D>; visible: () => boolean; now?: () => number; random?: () => number }

/**
 * One feed for the whole browser tab. Every page that shows a day's games listens to the same copy, so the list and a
 * game's own page can never disagree. The server says when to ask again; after a failure the wait grows from 3 seconds
 * to 30, and it recovers by itself.
 */
export const createFeed = (deps: Deps<LiveDoc>) => createPoller<LiveDoc, FeedState>(deps, EMPTY, (doc) => ({ games: Object.fromEntries(doc.games.map((g) => [g.gameId, g])), asOf: doc.asOf, failed: doc.stale }));

/** The same machinery for any document that carries its own time and says when to ask again. */
export function createPoller<D extends Polled, S extends { asOf: string | null; failed: boolean }>({ get, visible, now = Date.now, random = Math.random }: Deps<D>, empty: S, make: (doc: D) => S) {
  const days = new Map<string, Day<S>>();
  const plan = (date: string, d: Day<S>) => {
    if (d.timer) clearTimeout(d.timer);
    d.timer = null;
    if (!d.ears.size || !visible()) return;
    const wait = d.errors ? Math.min(30_000, 3_000 * 2 ** (d.errors - 1)) : d.next;
    if (wait !== null) d.timer = setTimeout(() => void ask(date, d), wait * (0.95 + random() * 0.1)); // spread visitors out a little
  };
  const ask = async (date: string, d: Day<S>) => {
    if (d.busy || !visible()) return;
    d.busy = true; d.askedAt = now();
    try {
      const doc = await get(date);
      // An answer older than the one on screen, from another server, is dropped.
      const older = d.state.asOf !== null && doc.asOf < d.state.asOf;
      d.state = older ? { ...d.state, failed: doc.stale } : make(doc);
      d.errors = 0; d.next = doc.nextMs;
    } catch { d.errors++; d.state = { ...d.state, failed: true }; }
    d.busy = false;
    d.ears.forEach((f) => f());
    plan(date, d);
  };
  return {
    read: (date: string) => days.get(date)?.state ?? empty,
    listen(date: string, ear: () => void) {
      let d = days.get(date);
      if (!d) days.set(date, (d = { state: empty, ears: new Set(), timer: null, busy: false, errors: 0, askedAt: -Infinity, next: null }));
      const day = d;
      day.ears.add(ear);
      if (!day.timer && !day.busy) { if (now() - day.askedAt > 3_000) void ask(date, day); else plan(date, day); }
      return () => { day.ears.delete(ear); if (!day.ears.size && day.timer) { clearTimeout(day.timer); day.timer = null; } };
    },
    /** The tab came back into view, or the network came back: catch up now instead of waiting. */
    wake() { for (const [date, d] of days) { if (!d.ears.size) continue; if (visible() && now() - d.askedAt > 2_000) { if (d.timer) clearTimeout(d.timer); d.timer = null; void ask(date, d); } else plan(date, d); } },
  };
}
