import type { Mode } from "@/lib/play/types";

/** One drawn scene per game, in the game's own colours. */
const W = "#fff";
const SCENES: Record<Mode, React.ReactNode> = {
  trivia: <><circle cx="100" cy="62" r="44" fill="#ff8a1f" /><path d="M56 62h88M100 18v88M69 31c17 17 17 45 0 62M131 31c-17 17-17 45 0 62" fill="none" stroke="#7a3b00" strokeWidth="4" /><g fontWeight="850" fontStyle="italic" fill={W}><text x="30" y="52" fontSize="42" transform="rotate(-14 30 52)">?</text><text x="158" y="44" fontSize="34" transform="rotate(12 158 44)">?</text><text x="150" y="106" fontSize="26">?</text><text x="28" y="104" fontSize="24">?</text></g></>,
  mystery: <><path d="M100 0 40 124h120z" fill="#fff" opacity=".16" /><ellipse cx="100" cy="114" rx="52" ry="8" fill="#fff" opacity=".3" /><path d="M100 22c11 0 17 8 17 18 0 9-5 16-9 19v5l22 8c7 3 10 9 10 17v24H60V89c0-8 3-14 10-17l22-8v-5c-4-3-9-10-9-19 0-10 6-18 17-18z" fill="#160a3a" /><text x="100" y="105" textAnchor="middle" fontSize="36" fontWeight="850" fontStyle="italic" fill="#d9b8ff">?</text></>,
  grid: <>{Array.from({ length: 9 }, (_, i) => <rect key={i} x={55 + (i % 3) * 31} y={15 + Math.floor(i / 3) * 31} width="27" height="27" rx="6" fill={[0, 4, 5, 6].includes(i) ? W : [2, 7].includes(i) ? "#ffd84a" : "#fff"} opacity={[0, 4, 5, 6, 2, 7].includes(i) ? 1 : 0.25} />)}<path d="M61 29l5 5 10-11M92 60l5 5 10-11M123 60l5 5 10-11M61 91l5 5 10-11" fill="none" stroke="#06564a" strokeWidth="4.500" strokeLinecap="round" strokeLinejoin="round" /></>,
  duel: <><path d="M62 98V52H42l34-38 34 38H90v46z" fill={W} /><path d="M112 26v46H92l34 38 34-38h-20V26z" fill="#3b0510" opacity=".75" /></>,
  career: <><path d="M22 96C44 96 40 44 66 44s22 40 46 40 18-60 66-60" fill="none" stroke={W} strokeWidth="5" strokeDasharray="2 11" strokeLinecap="round" />{[[22, 96, "#ffb52e"], [66, 44, "#ff6b57"], [112, 84, "#2fd3a3"], [178, 24, "#fff"]].map(([x, y, c], i) => <g key={i}><circle cx={x} cy={y} r="14" fill={c as string} stroke="#0b3f86" strokeWidth="4" /></g>)}</>,
  five: <><path d="M26 14v18a78 78 0 0 0 148 0V14M74 14v40h52V14" fill="none" stroke={W} strokeWidth="3" opacity=".55" />{[[100, 104], [44, 78], [156, 78], [70, 42], [130, 38]].map(([x, y], i) => <path key={i} transform={`translate(${x - 13} ${y - 14})`} d="M7 0c1 5 3 7 6 7s5-2 6-7l5 2c0 5 1 8 4 10l-2 16H0L-2 12c3-2 4-5 4-10z" fill={i % 2 ? "#ffd84a" : W} />)}</>,
  survival: <><path d="M110 6 58 70h34l-10 48 56-68h-34z" fill="#ffd84a" stroke={W} strokeWidth="3" strokeLinejoin="round" /></>,
};
export const GameArt = ({ mode, className = "" }: { mode: Mode; className?: string }) => <svg viewBox="0 0 200 124" className={className} aria-hidden>{SCENES[mode]}</svg>;

const BADGE: Record<string, [string, string]> = { tipoff: ["#4bb4ff", "1"], sweep: ["#ffb52e", "6"], week: ["#ff6b57", "7"], month: ["#c0c5e4", "30"], perfect: ["#2fd3a3", "100"], perfect10: ["#b57bff", "10×"], scout: ["#b57bff", "10"], onelook: ["#ffd84a", "1st"], grid: ["#2fd3a3", "9/9"], heat: ["#ff6b57", "10"], history: ["#ff7ac0", "5×3"], century: ["#ffd84a", "C"], nerd: ["#4bb4ff", "?!"], historian: ["#ffb52e", "25"], allstar: ["#ffd84a", "★"], survivor: ["#ffd84a", "20"], vault: ["#b57bff", "↺"], coach: ["#2fd3a3", "✎"] };
export function BadgeArt({ id, earned, size = 72 }: { id: string; earned: boolean; size?: number }) {
  const [c, t] = BADGE[id] ?? ["#4b8bff", "★"];
  return <svg viewBox="0 0 80 84" width={size} height={size * 1.05} aria-hidden opacity={earned ? 1 : 0.4}><path d="M26 50 16 82l14-6 8 8 6-26M54 50l10 32-14-6-8 8" fill={earned ? c : "#3b4380"} opacity=".7" /><path d="M40 2l11 7 13 0 4 12 10 8-4 12 4 12-10 8-4 12H51l-11 7-11-7H16l-4-12-10-8 4-12-4-12 10-8L16 9h13z" transform="scale(.86) translate(6.500 0)" fill={earned ? c : "#262c56"} stroke={earned ? "#fff" : "#3b4380"} strokeWidth="3" /><text x="40" y="42" textAnchor="middle" fontSize={t.length > 2 ? 17 : 23} fontWeight="850" fontStyle="italic" fill={earned ? "#0a0d20" : "#939ac2"}>{t}</text></svg>;
}

const COLORS = ["#ffb52e", "#b57bff", "#2fd3a3", "#ff6b57", "#4bb4ff", "#ff7ac0"];
export function Confetti() {
  return <div aria-hidden>{Array.from({ length: 46 }, (_, i) => { const x = (i * 37) % 100; return <span key={i} className="confetti" style={{ left: `${x}%`, background: COLORS[i % 6], animationDelay: `${(i % 9) * 60}ms`, ["--t" as string]: `${1700 + ((i * 131) % 1300)}ms`, ["--dx" as string]: `${((i * 53) % 160) - 80}px`, ["--r" as string]: `${((i * 97) % 900) - 300}deg` }} />; })}</div>;
}
