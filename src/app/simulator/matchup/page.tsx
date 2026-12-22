import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { MatchupSim } from "@/components/sim/matchup";
import { getTeamYear } from "@/lib/data";
import type { TeamYear } from "@/lib/sim/types";
import { SimNav } from "@/components/sim/parts";
import { Empty, PageTitle } from "@/components/ui";
import { DEFAULTS } from "@/lib/plans";
import { baseline } from "@/lib/sim/server";

export const revalidate = 1800;
export const metadata: Metadata = { title: "Dream matchup", description: "Simulate a game between any two NBA teams since 1996-97." };

export default async function Page() {
  const [b, now, history] = await Promise.all([baseline(), getTeamYear(), readFile(path.join(process.cwd(), "data", "history", "teams.json"), "utf8").then((x) => JSON.parse(x) as TeamYear[])]);
  if (!b || !now) return <div><SimNav here="/simulator/matchup" /><Empty title="Not ready yet">The simulator needs about three weeks of games to work with.</Empty></div>;
  return (
    <div>
      <SimNav here="/simulator/matchup" />
      <div className="mb-6"><PageTitle title="Dream matchup">Any two teams since 1996–97.</PageTitle></div>
      <MatchupSim recent={history.filter((t) => t.y > b.sim.season - (DEFAULTS.free.past_seasons ?? 99))} now={now.teams} teams={b.teams} model={b.sim.model} />
    </div>
  );
}
