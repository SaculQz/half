import type { Metadata } from "next";
import { TitleSim } from "@/components/sim/title";
import { SimNav } from "@/components/sim/parts";
import { Empty, PageTitle } from "@/components/ui";
import { baseline } from "@/lib/sim/server";

export const revalidate = 1800;
export const metadata: Metadata = { title: "Championship odds", description: "NBA title chances from 10,000 simulated seasons." };

export default async function Page() {
  const [b] = await Promise.all([baseline()]);
  if (!b) return <div><SimNav here="/simulator/title" /><Empty title="Not ready yet">The simulator needs about three weeks of games to work with.</Empty></div>;
  return (
    <div>
      <SimNav here="/simulator/title" />
      <div className="mb-6"><PageTitle title="Championship odds">The rest of the season, the play-in and the playoffs, start to finish.</PageTitle></div>
      <TitleSim sim={b.sim} teams={b.teams} initial={b.result} />
    </div>
  );
}
