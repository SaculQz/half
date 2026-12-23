import type { Metadata } from "next";
import { Practice } from "@/components/play/practice";
import { PageTitle } from "@/components/ui";
import { getTeams } from "@/lib/data";
export const revalidate = 3600;
export const metadata: Metadata = { title: "Practice" };
export default async function Page() { const { teams } = await getTeams(); return <div className="space-y-6"><PageTitle title="Practice">Extra rounds of any daily game.</PageTitle><Practice teams={teams} /></div>; }
