"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { LiveDoc } from "@/lib/types";
import type { Performance, PerformanceDoc } from "@/lib/performance";
import type { Tracker } from "@/lib/tracker-types";
import { createFeed, createPoller, EMPTY, type FeedState } from "@/lib/live-feed";

const feed = createFeed({
  visible: () => !document.hidden,
  get: async (date) => {
    const res = await fetch(`/api/live?date=${date}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(String(res.status));
    const doc = (await res.json()) as LiveDoc;
    if (!Array.isArray(doc.games) || !doc.asOf) throw new Error("not a scoreboard");
    return doc;
  },
});
export interface TrackerState { data: Tracker | null; asOf: string | null; failed: boolean }
const NOTHING: TrackerState = { data: null, asOf: null, failed: false };
const tracker = createPoller<Tracker, TrackerState>({
  visible: () => !document.hidden,
  get: async (id) => {
    const res = await fetch(`/api/tracker/${id}`, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as Tracker;
  },
}, NOTHING, (data) => ({ data, asOf: data.asOf, failed: data.stale }));
export interface PerformanceState { games: Record<number, Performance>; asOf: string | null; failed: boolean }
const IDLE: PerformanceState = { games: {}, asOf: null, failed: false };
const performance = createPoller<PerformanceDoc, PerformanceState>({
  visible: () => !document.hidden,
  get: async (date) => {
    const res = await fetch(`/api/tracker/day/${date}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as PerformanceDoc;
  },
}, IDLE, (d) => ({ games: Object.fromEntries(d.games.map((g) => [g.gameId, g])), asOf: d.asOf, failed: d.stale }));
/** Live performance percentages for a day. Members only: nothing is asked for otherwise. */
export function usePerformance(date: string, enabled: boolean): PerformanceState {
  const listen = useCallback((ear: () => void) => (enabled ? performance.listen(date, ear) : () => {}), [date, enabled]);
  return useSyncExternalStore(listen, () => (enabled ? performance.read(date) : IDLE), () => IDLE);
}
if (typeof window !== "undefined") for (const f of [feed, tracker, performance]) {
  document.addEventListener("visibilitychange", f.wake);
  window.addEventListener("online", f.wake);
  window.addEventListener("pageshow", f.wake);
}
/** The Live Game Tracker's numbers for one game. */
export function useTracker(id: number, enabled: boolean): TrackerState {
  const key = String(id), listen = useCallback((ear: () => void) => (enabled ? tracker.listen(key, ear) : () => {}), [key, enabled]);
  return useSyncExternalStore(listen, () => (enabled ? tracker.read(key) : NOTHING), () => NOTHING);
}

/** Live scores for one day, shared by every page in the tab. Asks only while something on screen needs them. */
export function useLive(date: string, enabled: boolean): FeedState {
  const listen = useCallback((ear: () => void) => (enabled ? feed.listen(date, ear) : () => {}), [date, enabled]);
  return useSyncExternalStore(listen, () => (enabled ? feed.read(date) : EMPTY), () => EMPTY);
}

/** The time, starting from the one the page was built with so the first draw matches. Pages are cached, so that one can be minutes old. */
export function useNow(built: string): number {
  const [now, setNow] = useState(() => Date.parse(built));
  useEffect(() => { const f = () => setNow(Date.now()); f(); const t = setInterval(f, 15_000); return () => clearInterval(t); }, []);
  return now;
}
