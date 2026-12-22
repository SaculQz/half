import type { Metadata } from "next";
import { Pricing } from "@/components/account/pricing";
export const metadata: Metadata = { title: "Free and Pro", description: "What everyone gets on Halfcourt, and what Pro adds." };
export default function Page() { return <Pricing />; }
