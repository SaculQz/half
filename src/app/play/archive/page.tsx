import type { Metadata } from "next";
import { Archive } from "@/components/play/hub";
import { PageTitle } from "@/components/ui";
export const metadata: Metadata = { title: "Archive" };
export default function Page() { return <div className="space-y-6"><PageTitle title="Archive">Every past daily, still playable.</PageTitle><Archive /></div>; }
