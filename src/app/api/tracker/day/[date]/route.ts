import { NextResponse } from "next/server";
import { nearby, readBoard } from "@/lib/board";
import { shareMs } from "@/lib/live";
import { memberBoard, type FullBoard } from "@/lib/performance";
import { currentUser, handle, HttpError, isPro, proOpen } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** Live performance percentages for a day's games. Part of Pro, checked here. */
export const GET = (_: Request, { params }: { params: Promise<{ date: string }> }) => handle(async () => {
  const { date } = await params;
  if (!nearby(date)) throw new HttpError(400, "date must be YYYY-MM-DD, within the past or next week");
  if (!isPro(await currentUser())) throw new HttpError(402, "Live performance is part of Pro.");
  let doc: FullBoard;
  try { doc = await readBoard(date); } catch (e) { console.error("performance:", e instanceof Error ? e.message : e); throw new HttpError(502, "Live performance is unavailable right now."); }
  return NextResponse.json(memberBoard(doc), { headers: proOpen() ? { "Cache-Control": "public, max-age=0, must-revalidate", "CDN-Cache-Control": `public, max-age=${doc.stale ? 2 : shareMs(doc.nextMs) / 1000}` } : { "Cache-Control": "private, no-store" } });
});
