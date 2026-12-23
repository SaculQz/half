import type { Metadata } from "next";
import { Suspense } from "react";
import { Confirm } from "@/components/auth/confirm";
export const metadata: Metadata = { title: "Confirm", robots: { index: false }, referrer: "no-referrer" };
export default function Page() { return <Suspense><Confirm /></Suspense>; }
