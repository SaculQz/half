"use client";
import { useEffect, useState } from "react";
import type { LiveGame } from "@/lib/types";

const POLL_MS = 60_000;
type State = { games: Record<number, LiveGame>; failed: boolean; at: string | null; date?: string };
const EMPTY: State = { games: {}, failed: false, at: null };

/** Polls live scores once a minute, only while `enabled` and only while the tab is visible. */
export function useLive(date: string, enabled: boolean): State {
  const [state, setState] = useState<State>(EMPTY);
  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/live?date=${date}`);
        if (!res.ok) throw new Error(String(res.status));
        const doc = (await res.json()) as { games: LiveGame[]; fetchedAt: string };
        if (!stop) setState({ games: Object.fromEntries(doc.games.map((g) => [g.gameId, g])), failed: false, at: doc.fetchedAt, date });
      } catch {
        if (!stop) setState((s) => ({ ...(s.date === date ? s : EMPTY), failed: true, date }));
      }
    };
    load();
    const t = setInterval(load, POLL_MS);
    document.addEventListener("visibilitychange", load);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", load); };
  }, [date, enabled]);
  // Never show one day's scores, or its error, on another day.
  return enabled && state.date === date ? state : EMPTY;
}
