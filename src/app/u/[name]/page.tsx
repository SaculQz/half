import type { Metadata } from "next";
import { PublicProfile } from "@/components/profile/public";
export const metadata: Metadata = { title: "Profile", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ name: string }> }) { return <PublicProfile name={(await params).name.slice(0, 40)} />; }
