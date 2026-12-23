import type { Metadata } from "next";
import { Collections } from "@/components/play/collections";
import { PageTitle } from "@/components/ui";
export const metadata: Metadata = { title: "History collections" };
export default function Page() { return <div className="space-y-6"><PageTitle title="History collections">Ten questions at a time, from the era you pick.</PageTitle><Collections /></div>; }
