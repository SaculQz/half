"use client";
import { useEffect, useRef, useState } from "react";
import { clockTime } from "@/lib/format";
import type { FeedState } from "@/lib/live-feed";

/** Pulses while scores are arriving. If they stop, the pulse stops too. */
export const LiveBadge = ({ fresh = true }: { fresh?: boolean }) => (
  <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] leading-5 font-extrabold tracking-wide text-white ${fresh ? "bg-loss" : "bg-raised"}`}><span aria-hidden className={`h-1.5 w-1.5 rounded-full bg-white ${fresh ? "live-dot" : "opacity-50"}`} />LIVE</span>
);

/** A team's score. It lifts and flashes for a moment when it goes up, never on first sight or for a correction. */
export function Points({ value, className = "" }: { value: number; className?: string }) {
  const last = useRef(value), [ups, setUps] = useState(0);
  useEffect(() => { if (value > last.current) setUps((n) => n + 1); last.current = value; }, [value]);
  return <span key={ups} className={`inline-block ${ups ? "score-up" : ""} ${className}`}>{value}</span>;
}

/** Swaps one true number for the next with a short fade. In-between values are never shown. */
export const Share = ({ value }: { value: number | null }) => <span key={value ?? "none"} className="fade-in inline-block">{value === null ? "–" : `${value.toFixed(1)}%`}</span>;

/** When the scores on screen were current, by the provider's clock. */
export function Updated({ live, className = "" }: { live: FeedState; className?: string }) {
  if (live.failed) return <span role="status" className={`text-warn ${className}`}>{live.asOf ? `Reconnecting. Last updated ${clockTime(live.asOf)}` : "Live scores are unavailable. Trying again."}</span>;
  return live.asOf ? <span className={`num ${className}`}>Last updated {clockTime(live.asOf)}</span> : null;
}
