"use client";
import { useSyncExternalStore } from "react";
import { tipoff } from "@/lib/tipoff";
const never = () => () => {};
const mine = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; } catch { return undefined; } };
/** A game's start in this visitor's time zone. The first paint is Eastern, because the server cannot know. */
export function useTip(iso: string, date?: string) { return tipoff(iso, useSyncExternalStore(never, mine, () => undefined), date); }
/** For running text: "7:30 PM CST". */
export function TipText({ iso, date }: { iso: string; date?: string }) { const t = useTip(iso, date); return <>{t.time ? `${t.day ? `${t.day}, ` : ""}${t.time} ${t.zone}` : "time to be set"}</>; }
/** The time something was checked, to the second, in this visitor's zone. */
export function Clock({ iso }: { iso: string }) {
  const zone = useSyncExternalStore(never, mine, () => undefined);
  return <>{new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true, timeZone: zone ?? "America/New_York" }).format(new Date(iso))}{zone ? "" : " ET"}</>;
}
