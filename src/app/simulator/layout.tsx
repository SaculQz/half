import { notFound } from "next/navigation";
import { SIMULATOR } from "@/lib/features";
export default function Layout({ children }: { children: React.ReactNode }) {
  if (!SIMULATOR) notFound();
  return children;
}
