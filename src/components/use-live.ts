"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { LiveDoc } from "@/lib/types";
import { createFeed, EMPTY, type FeedState } from "@/lib/live-feed";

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
if (typeof window !== "undefined") {
  document.addEventListener("visibilitychange", feed.wake);
  window.addEventListener("online", feed.wake);
  window.addEventListener("pageshow", feed.wake);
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
