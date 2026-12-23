import type { Metadata } from "next";
import { MyProfile } from "@/components/profile/mine";
export const metadata: Metadata = { title: "My Profile", robots: { index: false } };
export default function Page() { return <MyProfile />; }
