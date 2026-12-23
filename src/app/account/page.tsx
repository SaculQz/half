import type { Metadata } from "next";
import { AccountNav, AccountTitle } from "@/components/account/nav";
import { Overview } from "@/components/account/overview";
import { getGems, getTeams } from "@/lib/data";
export const revalidate = 1800;
export const metadata: Metadata = { title: "My Favorites" };
export default async function Page() {
  const [{ teams }, gems] = await Promise.all([getTeams(), getGems()]);
  return <div className="space-y-6"><AccountTitle title="My Favorites" /><AccountNav /><Overview teams={teams} players={(gems?.players ?? []).map((p) => ({ id: p.id, name: p.name, team: p.team }))} /></div>;
}
