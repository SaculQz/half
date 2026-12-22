import type { Metadata } from "next";
import { AccountNav, AccountTitle } from "@/components/account/nav";
import { SavedItems } from "@/components/account/saved";
export const metadata: Metadata = { title: "Saved" };
export default function Page() { return <div className="space-y-6"><AccountTitle title="Saved" /><AccountNav /><SavedItems /></div>; }
