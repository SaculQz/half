import type { Metadata } from "next";
import { TestCheckout } from "@/components/account/membership";
import { Back } from "@/components/ui";
export const metadata: Metadata = { title: "Test checkout", robots: { index: false } };
export default function Page() { return <div className="space-y-6"><Back href="/pricing">Free and Pro</Back><TestCheckout /></div>; }
