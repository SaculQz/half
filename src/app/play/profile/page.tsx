import type { Metadata } from "next";
import { Profile } from "@/components/play/profile";
export const metadata: Metadata = { title: "Your progress" };
export default function Page() { return <Profile />; }
