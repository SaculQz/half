import type { Metadata } from "next";
import { Freshness } from "@/components/freshness";
import { Tracker } from "@/components/tracker";
import { getMeta, getTeamMap, getTracker } from "@/lib/data";

export const revalidate = 300;
export const metadata: Metadata = { title: "Track record" };

export default async function TrackerPage() {
  const [doc, map, meta] = await Promise.all([getTracker(), getTeamMap(), getMeta()]);
  const teams = Object.fromEntries(Object.values(map).map((t) => [t.id, { abbr: t.abbr, name: t.name }]));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4"><h1>Track record</h1><Freshness meta={meta} /></div>
      <Tracker doc={doc} teams={teams} season={meta.season} />
    </div>
  );
}
