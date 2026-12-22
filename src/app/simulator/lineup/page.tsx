import type { Metadata } from "next";
import { LineupLab } from "@/components/sim/lineup";
import { getPool } from "@/lib/data";
import { SimNav } from "@/components/sim/parts";
import { Empty, PageTitle } from "@/components/ui";
import { baseline } from "@/lib/sim/server";

export const revalidate = 1800;
export const metadata: Metadata = { title: "Lineup builder", description: "Build a five-man NBA lineup from any season and test it." };

export default async function Page() {
  const [b, pool] = await Promise.all([baseline(), getPool()]);
  if (!b || !pool) return <div><SimNav here="/simulator/lineup" /><Empty title="Not ready yet">The simulator needs about three weeks of games to work with.</Empty></div>;
  return (
    <div>
      <SimNav here="/simulator/lineup" />
      <div className="mb-6"><PageTitle title="Lineup builder">Put five players together and test them against another five.</PageTitle></div>
      <LineupLab pool={pool} teams={b.teams} model={b.sim.model} />
    </div>
  );
}
