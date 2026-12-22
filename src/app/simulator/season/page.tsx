import type { Metadata } from "next";
import { SeasonSim } from "@/components/sim/season";
import { SimNav } from "@/components/sim/parts";
import { Empty, PageTitle } from "@/components/ui";
import { baseline } from "@/lib/sim/server";

export const revalidate = 1800;
export const metadata: Metadata = { title: "Season simulator", description: "Play out the rest of the NBA season thousands of times." };

export default async function Page() {
  const [b] = await Promise.all([baseline()]);
  if (!b) return <div><SimNav here="/simulator/season" /><Empty title="Not ready yet">The simulator needs about three weeks of games to work with.</Empty></div>;
  return (
    <div>
      <SimNav here="/simulator/season" />
      <div className="mb-6"><PageTitle title="Season simulator">Every remaining game, played out thousands of times.</PageTitle></div>
      <SeasonSim sim={b.sim} teams={b.teams} initial={b.result} />
    </div>
  );
}
