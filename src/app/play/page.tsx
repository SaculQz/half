import type { Metadata } from "next";
import { Hub } from "@/components/play/hub";
export const metadata: Metadata = { title: "NBA Games", description: "Six daily NBA challenges: trivia, mystery player, grid, higher or lower, career path and starting five." };
export default function Page() { return <Hub />; }
