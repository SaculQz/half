import type { Metadata } from "next";
import { Freshness } from "@/components/freshness";
import { PageTitle } from "@/components/ui";
import { Tracker } from "@/components/tracker";
import { getMeta, getTeamMap, getTracker } from "@/lib/data";

export const revalidate = 300;
export const metadata: Metadata = { title: "Prediction history" };

export default async function TrackerPage() {
  const [doc, map, meta] = await Promise.all([getTracker(), getTeamMap(), getMeta()]);
  const teams = Object.fromEntries(Object.values(map).map((t) => [t.id, { abbr: t.abbr, name: t.name, logo: t.logo, color: t.color, altColor: t.altColor }]));
  return (
    <div className="space-y-6">
      <PageTitle title="Prediction history" aside={<Freshness meta={meta} />} />
      <Tracker doc={doc} teams={teams} season={meta.season} />
    </div>
  );
}
