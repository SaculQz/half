"use client";
import { useCallback, useEffect, useState } from "react";
import { call } from "./play/store";
import { useMe } from "./me";

export type SaveKind = "trade" | "comparison";
export interface Saved { id: string; kind: SaveKind; title: string; /** The part of a link after "?". */ query: string; at: string }
const KEY = "halfcourt-saves-1", MAX = 50;
const local = (): Saved[] => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(x) ? x : []; } catch { return []; } };

/** Saved items. Members' live in their account; without one they stay on this device. */
export function useSaves(kind: SaveKind) {
  const { me, ready } = useMe();
  const [items, setItems] = useState<Saved[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mine = Boolean(me.user);
  const load = useCallback(async () => {
    try { setItems(mine ? (await call<Saved[]>("/api/saves")).filter((x) => x.kind === kind) : local().filter((x) => x.kind === kind)); } catch (e) { setError((e as Error).message); setItems([]); }
  }, [mine, kind]);
  useEffect(() => { if (ready) void load(); addEventListener("halfcourt-moved", load); return () => removeEventListener("halfcourt-moved", load); }, [ready, load]);
  const write = (all: Saved[]) => { try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch { setError("This browser is not letting the site save anything."); return false; } };
  const save = async (title: string, query: string): Promise<boolean> => {
    setError(null);
    try {
      if (mine) await call("/api/saves", { kind, title, query });
      else { const all = local().filter((x) => !(x.kind === kind && x.query === query)); if (!write([{ id: `${Date.now()}`, kind, title, query, at: new Date().toISOString() }, ...all].slice(0, MAX))) return false; }
      await load(); return true;
    } catch (e) { setError((e as Error).message); return false; }
  };
  const remove = async (id: string) => { setError(null); try { if (mine) await call("/api/saves", { remove: id }); else write(local().filter((x) => x.id !== id)); await load(); } catch (e) { setError((e as Error).message); } };
  return { items, save, remove, error, onDevice: !mine };
}
