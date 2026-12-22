import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Game } from "@/components/play/game";
import { getTeams } from "@/lib/data";
import { INFO } from "@/lib/play/rounds";
import type { Mode } from "@/lib/play/types";

export const revalidate = 3600;
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(INFO).map((mode) => ({ mode }));
type Props = { params: Promise<{ mode: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { const i = INFO[(await params).mode as Mode]; return i ? { title: i.name, description: i.how } : {}; }
export default async function Page({ params }: Props) {
  const { mode } = await params;
  if (!(mode in INFO)) notFound();
  const { teams } = await getTeams();
  return <Suspense fallback={<div className="skeleton h-[36rem] !rounded-3xl" role="status" aria-label="Loading" />}><Game mode={mode as Mode} teams={teams} /></Suspense>;
}
