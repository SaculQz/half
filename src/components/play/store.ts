"use client";
import { useCallback, useEffect, useState } from "react";
import type { Result } from "@/lib/play/progress";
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

export function useResults(): { results: Result[] | null; reload: () => void; error: string | null } {
  const { me, ready } = useMe();
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const name = me.user?.name;
  useEffect(() => {
    if (!ready) return;
    if (!name) { setResults(load().results); return; }
    let on = true;
    call<Result[]>("/api/play/history").then((r) => on && (setResults(r), setError(null))).catch((e) => on && setError(e.message));
    return () => { on = false; };
  }, [ready, name, n]);
  return { results, error, reload: useCallback(() => setN((x) => x + 1), []) };
}

interface Reply { view: View; state: State; saved: boolean; daily: boolean }
export function useRound(mode: Mode, round: string) {
  const { me, ready } = useMe();
  const [view, setView] = useState<View | null>(null);
  const [state, setState] = useState<State | undefined>();
  const [problem, setProblem] = useState<{ message: string; status: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [fresh, setFresh] = useState(false);          // finished just now, not on an earlier visit
  const k = `${mode}|${round}`, member = Boolean(me.user);
  const open = useCallback(async () => {
    setProblem(null); setView(null); setFresh(false);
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
      setView(r.view); setState(r.state); setSaved(r.saved); setFresh(r.view.done);
      if (!r.saved) {
        const b = load();
        const results = r.view.done && !b.results.some((x) => x.mode === mode && x.round === round) ? [{ mode, round, day: round === etDay() ? round : null, score: r.view.score, at: new Date().toISOString(), moves: r.state.moves.length }, ...b.results].slice(0, 3000) : b.results;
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
  return { view, problem, note, setNote, busy, saved, fresh, send, retry: open };
}

export type NameRow = [number, string, number, number];
let names: Promise<NameRow[]> | null = null;
export const loadNames = () => (names ??= call<NameRow[]>("/api/play/players").catch((e) => { names = null; throw e; }));
