import type { Metadata } from "next";
import { GemsBoard } from "@/components/gems/board";
import { TeamLogo } from "@/components/team-logo";
import { Empty, PageTitle, Panel, Section } from "@/components/ui";
import { getGems, getTeams } from "@/lib/data";
import { day, seasonLabel, signed } from "@/lib/format";
import { PARTS } from "@/lib/gems";

export const revalidate = 300;
export const metadata: Metadata = { title: "Hidden Gems", description: "Underrated NBA players, breakout candidates, improving rookies and rising defenders, found from real statistics." };

export default async function GemsPage() {
  const [doc, { teams }] = await Promise.all([getGems(), getTeams()]);
  if (!doc) return <div className="space-y-6"><PageTitle title="Hidden Gems" /><Empty title="Not enough games yet">Scouting starts once the season has about three weeks of results.</Empty></div>;
  const by = Object.fromEntries(teams.map((t) => [t.id, t]));
  const c = doc.check, t = doc.impactTest;
  const more = (x: number) => `${Math.abs(x).toFixed(1)} ${x >= 0 ? "more" : "fewer"}`;
  return (
    <div className="space-y-14">
      <div className="space-y-6">
        <PageTitle title="Hidden Gems" aside={<p className="text-[15px] text-dim">Results through {day(doc.through)}</p>}>Players doing more than their reputation says, found from {seasonLabel(doc.season)} numbers.</PageTitle>
        <GemsBoard players={doc.players} teams={teams} />
      </div>

      <Section title="How the Gem Score works" note="The same fixed formula for everyone, from 0 to 100. A perfectly ordinary player lands near 50.">
        <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
          <Panel className="p-5 sm:p-6"><ul className="space-y-5">{PARTS.map((p) => (
            <li key={p.key}><div className="flex items-baseline justify-between gap-4"><span className="text-lg font-bold">{p.label}</span><span className="score text-2xl">{Math.round(doc.weights[p.key] * 100)}%</span></div>
              <div className="mt-1.5 h-2.5 rounded-full bg-raised"><div className="h-full rounded-full bg-gradient-to-r from-[#7dfbe0] via-blue to-violet" style={{ width: `${doc.weights[p.key] * 100 / 0.3}%` }} /></div><p className="mt-1.5 text-[15px] text-soft">{p.what}</p></li>))}</ul></Panel>
          <Panel className="space-y-4 p-5 text-[15px] text-soft sm:p-6">
            <div><h3 className="text-lg text-ink">Who qualifies</h3><p>At least {doc.rules.games} games and {doc.rules.minutes} minutes, and active in the last three weeks. Scores from few minutes are pulled towards 50. The {doc.players.filter((p) => p.star).length} most prominent players are left off the list, though you can still compare against them.</p></div>
            <div><h3 className="text-lg text-ink">What impact means</h3><p>Points per 100 possessions a player is worth, learned from {t.learnedFrom.toLocaleString("en-US")} real five-man lineups. Tested on seasons it had not seen ({seasonLabel(t.seasons[0])} to {seasonLabel(t.seasons[1])}), it was sized correctly but far from certain: its correlation with how well-used lineups actually performed was {t.corrBig.toFixed(2)}.</p></div>
            <div><h3 className="text-lg text-ink">What it misses</h3><p>Box scores see little of on-ball defense, screening or spacing. Treat this as a reason to watch a player, not a verdict.</p></div>
          </Panel>
        </div>
      </Section>

      {c && <Section title="What became of past gems" note={`Each season's top three on New Year's Day, using only games played by then, and what they averaged the rest of the way.`}>
        <Panel className="mb-4 p-5 text-soft"><p>Across {c.top.n} top-25 picks from {seasonLabel(c.seasons[0])} to {seasonLabel(c.seasons[1])}, their teams gave them {more(c.top.minutes)} minutes a game afterwards, against {more(c.rest.minutes)} for everyone else. Their Game Score held about level ({signed(c.top.level)}). So the score is good at finding players who are already better than they look. It does not promise they will keep improving.</p></Panel>
        <div className="overflow-x-auto rounded-2xl border border-line bg-panel"><table className="num whitespace-nowrap"><thead><tr>{["Season", "Player", "Score", "Minutes", "Points"].map((h, i) => <th key={h} className={`px-4 py-3 ${i < 2 ? "text-left" : "text-right"}`}>{h}</th>)}</tr></thead>
          <tbody>{c.past.slice(0, 18).map((p) => <tr key={`${p.season}${p.name}`} className="border-t border-line"><td className="px-4 py-2.5 text-soft">{seasonLabel(p.season)}</td><td className="px-4"><span className="flex items-center gap-2.5 font-bold"><TeamLogo team={by[p.team]} size={26} />{p.name}</span></td><td className="px-4 text-right font-bold">{p.score}</td>
            <td className="px-4 text-right">{p.mpg.toFixed(1)} <span className="text-dim">to</span> <span className={p.mpgAfter > p.mpg ? "font-bold text-good" : ""}>{p.mpgAfter.toFixed(1)}</span></td><td className="px-4 text-right">{p.ppg.toFixed(1)} <span className="text-dim">to</span> <span className={p.ppgAfter > p.ppg ? "font-bold text-good" : ""}>{p.ppgAfter.toFixed(1)}</span></td></tr>)}</tbody></table></div>
      </Section>}
    </div>
  );
}
