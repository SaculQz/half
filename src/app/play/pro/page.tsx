import type { Metadata } from "next";
import { ProTable } from "@/components/play/pro";
import { PageTitle } from "@/components/ui";
export const metadata: Metadata = { title: "Free and Pro" };
export default function Page() { return <div className="space-y-6"><PageTitle title="Free and Pro">What everyone gets, and what Pro adds.</PageTitle><ProTable /></div>; }
