import type { Metadata } from "next";
import { PlayoffSim } from "@/components/sim/playoffs";
import { SimNav } from "@/components/sim/parts";
import { Empty, PageTitle } from "@/components/ui";
import { baseline } from "@/lib/sim/server";

export const revalidate = 1800;
export const metadata: Metadata = { title: "Playoff bracket simulator", description: "Simulate the NBA playoffs or fill in the bracket yourself." };

export default async function Page() {
  const [b] = await Promise.all([baseline()]);
  if (!b) return <div><SimNav here="/simulator/playoffs" /><Empty title="Not ready yet">The simulator needs about three weeks of games to work with.</Empty></div>;
  return (
    <div>
      <SimNav here="/simulator/playoffs" />
      <div className="mb-6"><PageTitle title="Playoff bracket">Let it play out, or pick the winners yourself.</PageTitle></div>
      <PlayoffSim sim={b.sim} teams={b.teams} initial={b.result} />
    </div>
  );
}
