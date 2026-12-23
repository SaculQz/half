"use client";
import { useEffect, useState, type ReactNode } from "react";
import type { Team } from "@/lib/types";
import { deepColor, teamColor } from "@/lib/color";

export type MiniTeam = Pick<Team, "id" | "abbr" | "slug" | "city" | "name" | "fullName" | "color" | "altColor" | "logo">;
let teams: Promise<MiniTeam[]> | null = null;
/** The 30 teams, fetched once and only when something needs them. */
export function useTeams(on = true): MiniTeam[] | null {
  const [t, setT] = useState<MiniTeam[] | null>(null);
  useEffect(() => { if (!on) return; let live = true; (teams ??= fetch("/api/teams").then((r) => { if (!r.ok) throw new Error(); return r.json() as Promise<MiniTeam[]>; }).catch((e) => { teams = null; throw e; })).then((x) => live && setT(x)).catch(() => {}); return () => { live = false; }; }, [on]);
  return t;
}

/* Drawn avatars: two background colors and a mark on a 64-unit square. */
const line = (d: ReactNode, w = 3.4) => <g fill="none" stroke="#fff" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">{d}</g>;
const BALL = <><circle cx="32" cy="32" r="16" fill="#ff8a1f" /><path d="M16 32h32M32 16v32M21 20.500c6 6.500 6 16.500 0 23M43 20.500c-6 6.500-6 16.500 0 23" fill="none" stroke="#5c2600" strokeWidth="2.200" /></>;
const ART: Record<string, [string, string, ReactNode]> = {
  ball: ["#2b4fd8", "#7a35ff", BALL],
  hoop: ["#c22f4a", "#5a1140", <>{line(<><rect x="18" y="13" width="28" height="19" rx="2.500" /><path d="M27 25h10v-6H27z" /></>, 2.8)}<path d="M20 35h24" stroke="#ff9a3c" strokeWidth="4.500" strokeLinecap="round" />{line(<path d="M22 38l4 13h12l4-13M28 38l8 13M36 38l-8 13" />, 2)}</>],
  bolt: ["#0d7f8f", "#123a8a", <path key="b" d="M36 11L18 36h12l-3 17 19-26H33z" fill="#ffd84a" />],
  flame: ["#3a1262", "#a3246f", <g key="f"><path d="M33 10c3 8 13 12 13 25a14 14 0 0 1-28 0c0-6 3-9 6-13 1 4 3 5 5 6 1-7 0-12 4-18z" fill="#ff6b3d" /><path d="M32 31c1 5 6 6 6 11a6 6 0 0 1-12 0c0-4 4-6 6-11z" fill="#ffd84a" /></g>],
  whistle: ["#1d7a52", "#0b3d3a", <g key="w"><path d="M13 25h27l11-3v10l-9 2a12 12 0 1 1-22-3l-7-1z" fill="#fff" /><circle cx="31" cy="37" r="4.500" fill="#0b3d3a" /><path d="M36 15v5M44 13l-2 6M28 15l2 5" stroke="#ffd84a" strokeWidth="3" strokeLinecap="round" /></g>],
  clock: ["#8a1f2f", "#24102f", <g key="c"><rect x="13" y="18" width="38" height="28" rx="6" fill="#12060d" stroke="#fff" strokeWidth="2.600" /><text x="32" y="40" textAnchor="middle" fontSize="21" fontWeight="850" fontStyle="italic" fill="#ff5c5c">24</text></g>],
  sneaker: ["#5a2fb8", "#1c49b8", <g key="s"><path d="M14 20l12-3c2 7 6 11 14 13 7 2 11 4 11 10H14z" fill="#fff" /><path d="M13 42h39v3a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3z" fill="#ff8370" /><path d="M27 24l5-2M30 29l5-3M35 32l4-3" stroke="#5a2fb8" strokeWidth="2.400" strokeLinecap="round" /></g>],
  jersey: ["#b8620e", "#6b1d3f", <g key="j"><path d="M22 13c1 6 4 8 10 8s9-2 10-8l6 3c0 7 1 10 5 13l-2 22H13l-2-22c4-3 5-6 5-13z" fill="#fff" /><text x="32" y="45" textAnchor="middle" fontSize="18" fontWeight="850" fontStyle="italic" fill="#6b1d3f">1</text></g>],
  crown: ["#6b4a05", "#1c1405", <g key="k"><path d="M12 22l10 9 10-16 10 16 10-9-5 25H17z" fill="#ffd45c" /><circle cx="32" cy="39" r="3.400" fill="#a3246f" /><circle cx="22" cy="40" r="2.300" fill="#1c49b8" /><circle cx="42" cy="40" r="2.300" fill="#1c49b8" /></g>],
  trophy: ["#17337f", "#43258f", <g key="t"><path d="M21 13h22v12a11 11 0 0 1-22 0z" fill="#ffd45c" /><path d="M21 17h-7c0 8 3 11 8 12M43 17h7c0 8-3 11-8 12" fill="none" stroke="#ffd45c" strokeWidth="3" /><path d="M30 36h4v7h-4zM23 43h18v6H23z" fill="#ffe9a8" /></g>],
  comet: ["#0a1a3f", "#7d1a66", <g key="m"><path d="M54 10L30 26l-6 14 14-4z" fill="#ff7ac0" opacity=".85" /><path d="M56 22L36 30l-8 12 12-3z" fill="#ffd84a" opacity=".8" /><g transform="translate(-7 9) scale(.84)">{BALL}</g></g>],
  diamond: ["#06564a", "#0b2f5f", <g key="d"><path d="M20 17h24l9 12-21 22-21-22z" fill="#5fe9cf" /><path d="M11 29h42M25 17l-4 12 11 22 11-22-4-12" fill="none" stroke="#06564a" strokeWidth="2.200" strokeLinejoin="round" /></g>],
};
export function AvatarArt({ id, size }: { id: string; size: number }) {
  const [a, b, art] = ART[id] ?? ART.ball;
  return <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden className="block"><defs><linearGradient id={`av-${id}`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs><rect width="64" height="64" fill={`url(#av-${id})`} />{art}</svg>;
}
/** Somebody's picture, always a circle. */
export function Avatar({ avatar, photo, size = 44, className = "" }: { avatar: string; photo: string | null; size?: number; className?: string }) {
  const [bad, setBad] = useState<string | null>(null);
  return <span className={`block shrink-0 overflow-hidden rounded-full bg-raised ${className}`} style={{ width: size, height: size }}>{avatar === "photo" && photo && bad !== photo
    // eslint-disable-next-line @next/next/no-img-element -- already the right size, and private
    ? <img src={`/api/avatar/${photo}`} alt="" width={size} height={size} className="h-full w-full object-cover" onError={() => setBad(photo)} /> : <AvatarArt id={avatar} size={size} />}</span>;
}

/** The backdrop at the top of a profile. */
export function bannerStyle(id: string, team: MiniTeam | null | undefined): string {
  const rings = "repeating-radial-gradient(circle at 100% 120%, transparent 0 46px, #ffffff12 46px 49px)";
  switch (id) {
    case "night": return `${rings}, linear-gradient(115deg,#0d1b52,#3b1378 60%,#141a4d)`;
    case "sunset": return `${rings}, linear-gradient(115deg,#3b1378,#a3246f 48%,#e0672f)`;
    case "hardwood": return "repeating-linear-gradient(92deg,#0000 0 54px,#0002 54px 56px), repeating-linear-gradient(2deg,#fff0 0 19px,#fff1 19px 20px), linear-gradient(115deg,#7a3f12,#b36a28 55%,#6b340e)";
    case "gold": return `radial-gradient(30rem 14rem at 80% -20%,#ffe9a8aa,transparent), ${rings}, linear-gradient(115deg,#3a2803,#9a6a10 55%,#4a3304)`;
    case "aurora": return "radial-gradient(28rem 16rem at 15% 110%,#2fd3a3cc,transparent 70%), radial-gradient(30rem 18rem at 85% -10%,#9a6bffdd,transparent 70%), radial-gradient(24rem 14rem at 55% 120%,#4bb4ffbb,transparent 70%), #0a1030";
    case "blueprint": return "repeating-linear-gradient(0deg,#ffffff17 0 1px,transparent 1px 26px), repeating-linear-gradient(90deg,#ffffff17 0 1px,transparent 1px 26px), radial-gradient(circle at 88% 130%,transparent 118px,#ffffff66 119px 121px,transparent 122px), linear-gradient(115deg,#0e3a8f,#0b2766)";
    default: return team ? `${rings}, linear-gradient(115deg, ${deepColor(team as Team)}, color-mix(in oklab, ${teamColor(team as Team)} 62%, #080a19) 55%, ${deepColor(team as Team)})` : `${rings}, linear-gradient(115deg,#17337f,#43258f 60%,#7d1a66)`;
  }
}
