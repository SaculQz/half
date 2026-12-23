import type { Metadata } from "next";
import { MoreRows } from "@/components/more/rows";
export const metadata: Metadata = { title: "More" };
export default function Page() { return <div className="space-y-6"><h1>More</h1><MoreRows /></div>; }
