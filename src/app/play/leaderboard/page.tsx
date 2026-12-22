import type { Metadata } from "next";
import { Leaderboard } from "@/components/play/leaderboard";
import { PageTitle } from "@/components/ui";
export const metadata: Metadata = { title: "Leaderboards" };
export default function Page() { return <div className="space-y-6"><PageTitle title="Leaderboards">Points from daily challenges.</PageTitle><Leaderboard /></div>; }
