import type { Team } from "@/lib/types";
import { deepColor, teamColor } from "@/lib/color";

type Colors = Pick<Team, "color" | "altColor" | "abbr">;

/** A drawn jersey in team colours with his real number. Used in place of photographs. */
export function Jersey({ team, number, name, size = 120, className = "" }: { team: Colors; number: string | null; name: string; size?: number; className?: string }) {
  const main = deepColor(team), trim = teamColor(team);
  const parts = name.replace(/ (Jr\.|Sr\.|II|III|IV)$/, "").split(" ");
  const last = parts.slice(1).join(" ") || parts[0];
  const id = `j${team.abbr}${number ?? "x"}`;
  return (
    <svg viewBox="0 0 120 132" width={size} height={size * 1.1} className={className} role="img" aria-label={`${name}${number ? `, number ${number}` : ""}`}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor={trim} /><stop offset=".55" stopColor={main} /><stop offset="1" stopColor={main} /></linearGradient></defs>
      <path d="M34 6c2 18 10 27 26 27S84 24 86 6l13 4c-1 20 3 32 13 40l-4 78c-30 5-66 5-96 0L8 50c10-8 14-20 13-40z" fill={`url(#${id})`} stroke="#fff" strokeOpacity=".35" strokeWidth="1.500" strokeLinejoin="round" />
      <path d="M34 6c2 18 10 27 26 27S84 24 86 6M21 10c1 20-3 32-13 40M99 10c-1 20 3 32 13 40" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="3.500" strokeLinecap="round" />
      <text x="60" y="52" textAnchor="middle" fill="#fff" fontSize={last.length > 11 ? 8.5 : last.length > 8 ? 10 : 12} fontWeight="750" letterSpacing=".04em">{last}</text>
      <text x="60" y="106" textAnchor="middle" fill="#fff" fontSize="54" fontWeight="850" fontStyle="italic" letterSpacing="-.04em">{number ?? parts.map((p) => p[0]).join("").slice(0, 2)}</text>
    </svg>
  );
}

/** The score, set in a cut stone that is lit further down the higher the score. */
export function GemScore({ score, size = 88, id }: { score: number; size?: number; id: string | number }) {
  const lit = 100 - score;
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={`Gem Score ${score} out of 100`}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#7dfbe0" /><stop offset=".5" stopColor="#4b8bff" /><stop offset="1" stopColor="#9a6bff" /></linearGradient>
          <clipPath id={`c${id}`}><rect x="0" y={lit} width="100" height={score} /></clipPath>
        </defs>
        <path d="M22 10h56l18 28-46 56L4 38z" fill="#1a1f42" stroke="#3b4380" strokeWidth="2" strokeLinejoin="round" />
        <path d="M22 10h56l18 28-46 56L4 38z" fill={`url(#g${id})`} clipPath={`url(#c${id})`} />
        <path d="M4 38h92M22 10l12 28 16 56 16-56 12-28M34 38l16-28 16 28" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="1.500" strokeLinejoin="round" />
        <path d="M22 10h56l18 28-46 56L4 38z" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <span className="score absolute text-white [text-shadow:0_2px_8px_#050817,0_0_3px_#050817]" style={{ fontSize: size * 0.36, top: size * 0.27 }}>{score}</span>
    </span>
  );
}

export function Spark({ data, color, width = 120, height = 36 }: { data: (number | null)[]; color: string; width?: number; height?: number }) {
  const v = data.filter((x): x is number => x !== null);
  if (v.length < 3) return null;
  const lo = Math.min(...v), hi = Math.max(...v), pts = v.map((x, i) => [3 + (i / (v.length - 1)) * (width - 6), height - 4 - ((x - lo) / Math.max(1e-6, hi - lo)) * (height - 8)]);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-9 w-full" preserveAspectRatio="none" aria-hidden>
      <polygon points={`3,${height} ${line} ${width - 3},${height}`} fill={color} opacity=".16" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="2.500" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
