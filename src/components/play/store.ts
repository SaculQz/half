"use client";
import { useCallback, useEffect, useState } from "react";
import type { Deep } from "@/lib/play/deep";
import { progress, type Progress, type Result } from "@/lib/play/progress";
import { etDay } from "@/lib/play/rounds";
import type { Action, Mode, State, View } from "@/lib/play/types";
import { useMe } from "../me";

/** Guests keep their rounds on this device. Members' rounds live on the server and follow them around. */
interface Box { open: Record<string, State>; results: Result[] }
const KEY = "halfcourt-play-1";
let mem: Box = { open: {}, results: [] };
function load(): Box { try { const x = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (x && typeof x.open === "object" && Array.isArray(x.results)) mem = x; } catch { /* private browsing: this visit only */ } return mem; }
function store(b: Box) { mem = b; try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* as above */ } }

const call = async <T,>(url: string, json?: unknown): Promise<T> => {
  let r: Response;
  try { r = await fetch(url, json === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(json) }); }
  catch { throw Object.assign(new Error("You seem to be offline. Your round is safe; try again when you are back."), { status: 0 }); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error ?? "Something went wrong. Try again in a moment."), { status: r.status });
  return d as T;
};
export { call };

interface History { day: string; total: number; results: Result[]; progress: Progress; deep: Deep | null }
export interface MyGames { /** Latest first. The whole history for Pro and for guests on their own device, the latest few for free members. */ results: Result[] | null; progress: Progress | null; total: number; /** Only ever sent to Pro. */ deep: Deep | null; reload: () => void; error: string | null }
export function useResults(): MyGames {
  const { me, ready } = useMe();
  const [h, setH] = useState<History | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const name = me.user?.name;
  useEffect(() => {
    if (!ready) return;
    if (!name) { const results = load().results, day = etDay(); setH({ day, total: results.length, results, progress: progress(results, day), deep: null }); return; }
    let on = true;
    call<History>("/api/play/history").then((r) => on && (setH(r), setError(null))).catch((e) => on && setError(e.message));
    return () => { on = false; };
  }, [ready, name, n]);
  useEffect(() => { const again = () => setN((x) => x + 1); addEventListener("halfcourt-moved", again); return () => removeEventListener("halfcourt-moved", again); }, []);
  // A page left open past midnight Eastern looks again, so yesterday's games do not count as today's.
  const day = h?.day;
  useEffect(() => { if (!day) return; const i = setInterval(() => { if (etDay() !== day) setN((x) => x + 1); }, 30_000); return () => clearInterval(i); }, [day]);
  return { results: h?.results ?? null, progress: h?.progress ?? null, total: h?.total ?? 0, deep: h?.deep ?? null, error, reload: useCallback(() => setN((x) => x + 1), []) };
}

interface Reply { view: View; state: State; saved: boolean; daily: boolean; earned?: string[] }
export function useRound(mode: Mode, round: string) {
  const { me, ready } = useMe();
  const [view, setView] = useState<View | null>(null);
  const [state, setState] = useState<State | undefined>();
  const [problem, setProblem] = useState<{ message: string; status: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [fresh, setFresh] = useState(false);          // finished just now, not on an earlier visit
  const [earned, setEarned] = useState<string[]>([]); // badges from the round just finished
  const k = `${mode}|${round}`, member = Boolean(me.user);
  const open = useCallback(async () => {
    setProblem(null); setView(null); setFresh(false); setEarned([]);
    const mine = member ? undefined : load().open[k];
    try { const r = await call<Reply>("/api/play", { mode, round, state: mine }); setView(r.view); setState(r.state); setSaved(r.saved); }
    catch (e) {
      const x = e as Error & { status: number };
      if (mine && x.status === 400) { const b = load(); delete b.open[k]; store(b); try { const r = await call<Reply>("/api/play", { mode, round }); setView(r.view); setState(r.state); return; } catch { /* report the first problem */ } }
      setProblem({ message: x.message, status: x.status });
    }
  }, [k, mode, round, member]);
  useEffect(() => { if (ready) void open(); }, [ready, open]);
  const send = useCallback(async (action: Action): Promise<View | null> => {
    if (busy) return null;
    setBusy(true); setNote(null);
    try {
      const r = await call<Reply>("/api/play", { mode, round, action, state: member ? undefined : state });
      setView(r.view); setState(r.state); setSaved(r.saved); setFresh(r.view.done); if (r.earned?.length) setEarned(r.earned);
      if (!r.saved) {
        const b = load();
        const results = r.view.done && !b.results.some((x) => x.mode === mode && x.round === round) ? [{ mode, round, day: round === etDay() ? round : null, score: r.view.score, at: new Date().toISOString(), moves: r.state.moves.length, hits: r.view.marks.filter((m) => m === "hit").length, asked: r.view.marks.length }, ...b.results].slice(0, 3000) : b.results;
        if (results !== b.results) { const had = new Set(progress(b.results, etDay()).badges.filter((x) => x.earned).map((x) => x.key)); setEarned(progress(results, etDay()).badges.filter((x) => x.earned && !had.has(x.key)).map((x) => x.key)); }
        const keys = Object.keys(b.open).filter((x) => x !== k).slice(-60);
        store({ open: { ...Object.fromEntries(keys.map((x) => [x, b.open[x]])), [k]: r.state }, results });
      }
      return r.view;
    } catch (e) {
      const x = e as Error & { status: number };
      setNote(x.message);
      if (x.status === 409) void open();
      return null;
    } finally { setBusy(false); }
  }, [busy, mode, round, member, state, k, open]);
  return { view, problem, note, setNote, busy, saved, fresh, earned, send, retry: open };
}

const FAVS = "halfcourt-favorites-1", SAVES = "halfcourt-saves-1";
const read = (k: string) => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } };
/** What a guest has done on this device that an account could take over. */
export function guestThings() {
  const b = load(), open = Object.fromEntries(Object.entries(b.open).filter(([, s]) => s.moves?.length)), f = read(FAVS), saves = read(SAVES), teams = Array.isArray(f?.teams) ? f.teams : [], players = Array.isArray(f?.players) ? f.players : [];
  return { open, at: Object.fromEntries(b.results.map((r) => [`${r.mode}|${r.round}`, r.at])), teams, players, saves: Array.isArray(saves) ? saves : [], rounds: Object.keys(open).length, any: Object.keys(open).length + teams.length + players.length + (Array.isArray(saves) ? saves.length : 0) > 0 };
}
/** Moves it into the account. The server replays every round, then this device forgets what was taken over. */
export async function bringOver(): Promise<{ rounds: number; kept: number } | null> {
  const g = guestThings();
  if (!g.any) return null;
  const r = await call<{ rounds: number; kept: number }>("/api/profile/import", { open: g.open, at: g.at, teams: g.teams, players: g.players, saves: g.saves });
  const b = load(); store({ open: {}, results: b.results.filter((x) => !(`${x.mode}|${x.round}` in g.open)) });
  try { localStorage.removeItem(FAVS); localStorage.removeItem(SAVES); } catch { /* storage is blocked, so there was nothing there */ }
  dispatchEvent(new Event("halfcourt-moved"));
  return r;
}

export type NameRow = [number, string, number, number];
let names: Promise<NameRow[]> | null = null;
export const loadNames = () => (names ??= call<NameRow[]>("/api/play/players").catch((e) => { names = null; throw e; }));
