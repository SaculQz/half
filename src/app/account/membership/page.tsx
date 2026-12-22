import type { Metadata } from "next";
import { AccountNav, AccountTitle } from "@/components/account/nav";
import { MembershipPage } from "@/components/account/membership";
export const metadata: Metadata = { title: "Membership" };
export default function Page() { return <div className="space-y-6"><AccountTitle title="Membership" /><AccountNav /><MembershipPage /></div>; }
