"use client";
import { useEffect, useRef, useState } from "react";
import type { Team } from "@/lib/types";
import { teamColor } from "@/lib/color";

/** Official logo from ESPN's image host, with the abbreviation as a fallback if it cannot load. */
export function TeamLogo({ team, size = 28 }: { team: Pick<Team, "abbr" | "logo" | "color" | "altColor">; size?: number }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // An image can fail before React attaches onError.
  useEffect(() => { if (img.current?.complete && img.current.naturalWidth === 0) setFailed(true); }, []);
  if (failed) {
    return (
      <span aria-hidden className="figure inline-flex shrink-0 items-center justify-center border-b-2 text-ink"
        style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36), borderColor: teamColor(team) }}>
        {team.abbr}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- remote logos are already small; optimising them costs quota
  return <img ref={img} src={team.logo} alt="" width={size} height={size} loading="lazy" decoding="async"
    className="shrink-0 object-contain" style={{ width: size, height: size }} onError={() => setFailed(true)} />;
}
