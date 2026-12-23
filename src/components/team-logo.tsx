"use client";
import { useEffect, useRef, useState } from "react";
import type { Team } from "@/lib/types";
import { deepColor } from "@/lib/color";

export type LogoTeam = Pick<Team, "abbr" | "logo" | "color" | "altColor">;

/** Official logo from ESPN's image host, with a team-coloured badge as a fallback if it cannot load. */
export function TeamLogo({ team, size = 28, className = "", eager = false, ghost = false }: { team: LogoTeam; size?: number; className?: string; eager?: boolean; ghost?: boolean }) {
  const [failed, setFailed] = useState(!team.logo);
  const img = useRef<HTMLImageElement>(null);
  // Lists reuse this element for other teams.
  const [shown, setShown] = useState(team.logo);
  if (shown !== team.logo) { setShown(team.logo); setFailed(!team.logo); }
  // An image can fail before React attaches onError.
  useEffect(() => { if (img.current?.complete && img.current.naturalWidth === 0) setFailed(true); }, []);
  if (failed) {
    if (ghost) return null;
    return (
      <span aria-hidden className={`logo score inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full text-white ring-2 ring-white/20 ${className}`}
        style={{ width: size, height: size, containerType: "inline-size", background: deepColor(team) }}>
        <span style={{ fontSize: "max(9px, 30cqw)" }}>{team.abbr}</span>
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- remote logos are already small; optimising them costs quota
  return <img ref={img} src={team.logo} alt="" width={size} height={size} loading={eager ? "eager" : "lazy"} decoding="async"
    className={`logo shrink-0 object-contain ${className}`} style={{ width: size, height: size }} onError={() => setFailed(true)} />;
}
