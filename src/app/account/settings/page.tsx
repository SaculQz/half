import type { Metadata } from "next";
import { AccountNav, AccountTitle } from "@/components/account/nav";
import { Settings } from "@/components/account/settings";
export const metadata: Metadata = { title: "Settings" };
export default function Page() { return <div className="space-y-6"><AccountTitle title="Settings" /><AccountNav /><Settings /></div>; }
