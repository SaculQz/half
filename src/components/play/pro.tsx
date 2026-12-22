"use client";
import Link from "next/link";
import { useMe } from "../me";
const ROWS: [string, string | boolean, string | boolean][] = [
  ["All six daily challenges", true, true], ["Leaderboards and friends", true, true], ["Streaks, XP, levels and badges", true, true], ["Hidden Gems list, filters and scouting reports", true, true], ["Every simulator tool", true, true],
  ["Practice rounds", "3 a day", "Unlimited"], ["Categories, difficulty and team quizzes", false, true], ["Archive of past dailies", false, true], ["Survival mode", false, true], ["Advanced personal statistics", false, true],
  ["Player comparison and percentile profiles", false, true], ["Seasons per simulation", "1,000", "10,000"], ["Title and injury what-ifs over a season", false, true], ["Historical teams and players", "Last 5 seasons", "Back to 1996–97"],
];
export function ProTable() {
  const { me, ready } = useMe();
  const cell = (x: string | boolean) => (x === true ? <span className="text-xl font-extrabold text-good" aria-label="Included">✓</span> : x === false ? <span className="text-dim" aria-label="Not included">–</span> : x);
  return (
    <div className="space-y-6">
      {ready && (me.proOpen ? <p className="rounded-2xl border border-violet/50 bg-[linear-gradient(120deg,#2a1c66,#11142c_70%)] p-5 text-lg"><b>Pro is open to everyone for now.</b> There is nothing to buy yet, so everything below works without paying.</p> : me.user?.plan === "pro" ? <p className="rounded-2xl border border-line bg-panel p-5 text-lg">You are on Pro.</p> : <p className="rounded-2xl border border-line bg-panel p-5 text-lg">Pro is not on sale yet. Everything in the Free column is yours to keep.</p>)}
      <div className="overflow-x-auto rounded-3xl border border-line bg-panel"><table className="num"><thead><tr><th className="px-4 py-4 text-left sm:px-6">What you get</th><th className="px-3 text-center !text-lg !text-ink">Free</th><th className="bg-violet/15 px-3 text-center !text-lg !text-ink">Pro</th></tr></thead><tbody>{ROWS.map(([k, a, b]) => <tr key={k} className="border-t border-line"><td className="px-4 py-3 font-semibold sm:px-6">{k}</td><td className="px-3 text-center">{cell(a)}</td><td className="bg-violet/15 px-3 text-center font-semibold">{cell(b)}</td></tr>)}</tbody></table></div>
      <Link href="/play" className="link font-bold">Back to the games</Link>
    </div>
  );
}
