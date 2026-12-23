"use client";
import { useEffect, useSyncExternalStore } from "react";
import { useMe } from "./me";
import { call } from "./play/store";

export interface Favorites { teams: number[]; players: number[] }
const KEY = "halfcourt-favorites-1", NONE: Favorites = { teams: [], players: [] };
let state: { fav: Favorites | null; owner: string | null; error: string | null } = { fav: null, owner: null, error: null };
const ears = new Set<() => void>();
const set = (x: Partial<typeof state>) => { state = { ...state, ...x }; ears.forEach((f) => f()); };
const local = (): Favorites => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? "null"); return Array.isArray(x?.teams) && Array.isArray(x?.players) ? x : NONE; } catch { return NONE; } };

/** Teams and players someone follows. Members' are kept in their account, everyone else's on this device. */
export function useFavorites() {
  const { me, ready } = useMe(), owner = me.user?.name ?? "";
  const s = useSyncExternalStore((f) => { ears.add(f); return () => { ears.delete(f); }; }, () => state, () => state);
  useEffect(() => {
    if (!ready || state.owner === owner) return;
    set({ owner, fav: owner ? null : local(), error: null });
    if (owner) call<Favorites>("/api/favorites").then((fav) => { if (state.owner === owner) set({ fav }); }).catch((e) => set({ fav: NONE, error: (e as Error).message }));
  }, [ready, owner]);
  // Signing up moves a guest's things into the account; this reads them again from there.
  useEffect(() => { const again = () => { if (owner) call<Favorites>("/api/favorites").then((fav) => set({ fav })).catch(() => {}); }; addEventListener("halfcourt-moved", again); return () => removeEventListener("halfcourt-moved", again); }, [owner]);
  const toggle = async (kind: "team" | "player", ref: number) => {
    const k = kind === "team" ? "teams" : "players", now = state.fav ?? NONE, on = !now[k].includes(ref);
    const next = { ...now, [k]: on ? [...now[k], ref] : now[k].filter((x) => x !== ref) };
    set({ fav: next, error: null });
    if (owner) { try { set({ fav: await call<Favorites>("/api/favorites", { kind, ref, on }) }); } catch (e) { set({ fav: now, error: (e as Error).message }); } }
    else { try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { set({ error: "This browser is not letting the site save anything." }); } }
  };
  return { fav: s.fav, error: s.error, toggle };
}

export function Follow({ kind, id, name }: { kind: "team" | "player"; id: number; name: string }) {
  const { fav, toggle } = useFavorites(), on = Boolean(fav?.[kind === "team" ? "teams" : "players"].includes(id));
  return (
    <button type="button" disabled={!fav} aria-pressed={on} aria-label={`${on ? "Unfollow" : "Follow"} ${name}`} onClick={() => void toggle(kind, id)} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[15px] font-bold ring-1 transition-colors ${on ? "bg-warn text-[#050817] ring-warn" : "bg-night/60 ring-white/20 hover:bg-raised"}`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.200" strokeLinejoin="round" aria-hidden><path d="M12 2.500l2.900 6.200 6.800.8-5 4.600 1.400 6.700L12 17.400l-6.100 3.400 1.400-6.700-5-4.600 6.800-.8z" /></svg>{on ? "Following" : "Follow"}
    </button>
  );
}
