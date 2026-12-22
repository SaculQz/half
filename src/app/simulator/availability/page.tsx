import type { Metadata } from "next";
import { Availability } from "@/components/sim/availability";
import { getPool, getTeam } from "@/lib/data";
import { SimNav } from "@/components/sim/parts";
import { Empty, PageTitle } from "@/components/ui";
import { baseline } from "@/lib/sim/server";

export const revalidate = 1800;
export const metadata: Metadata = { title: "Player availability", description: "See what happens to an NBA team when a player is in or out." };

export default async function Page() {
  const [b, pool] = await Promise.all([baseline(), getPool()]);
  if (!b || !pool) return <div><SimNav here="/simulator/availability" /><Empty title="Not ready yet">The simulator needs about three weeks of games to work with.</Empty></div>;
  // The injury list uses ESPN's player ids, so match names within each team.
  const key = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, "").replace(/[^a-z]/g, "");
  const status: Record<number, string> = {};
  for (const t of b.teams) {
    const doc = await getTeam(t.slug);
    for (const r of doc?.roster ?? []) if (r.status) { const p = pool.rows.find((x) => x[2] === t.id && key(x[1]) === key(r.name)); if (p) status[p[0]] = r.status; }
  }
  return (
    <div>
      <SimNav here="/simulator/availability" />
      <div className="mb-6"><PageTitle title="Who plays?">Switch players in or out and see what it costs.</PageTitle></div>
      <Availability sim={b.sim} pool={pool} teams={b.teams} initial={b.result} status={status} />
    </div>
  );
}
