import { NextResponse, type NextRequest } from "next/server";
import { shareMs } from "@/lib/live";
import { nearby, readBoard } from "@/lib/board";
import { publicBoard } from "@/lib/performance";

/** One day's live scores. The CDN and this function each hold one answer for a few seconds, so any number of visitors costs one upstream request. */
export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") ?? "";
  if (!nearby(date)) {
    return NextResponse.json({ error: "date must be YYYY-MM-DD, within the past or next week" }, { status: 400 });
  }
  try {
    const doc = await readBoard(date);
    // No stale-while-revalidate: it hands out the old scores once more before fetching new ones.
    const share = doc.stale ? 2 : shareMs(doc.nextMs) / 1000;
    return NextResponse.json(publicBoard(doc), { headers: { "Cache-Control": "public, max-age=0, must-revalidate", "CDN-Cache-Control": `public, max-age=${share}` } });
  } catch (e) {
    console.error("live scores:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Live scores are unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
