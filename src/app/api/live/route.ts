import { NextResponse, type NextRequest } from "next/server";
import { shareMs } from "@/lib/live";
import { createSource } from "@/lib/live-source";

const read = createSource();

/** One day's live scores. The CDN and this function each hold one answer for a few seconds, so any number of visitors costs one upstream request. */
export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") ?? "";
  const ms = Date.parse(`${date}T12:00:00Z`);
  // Only nearby dates, so the endpoint cannot be used to flood the upstream with cache misses.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(ms) || Math.abs(ms - Date.now()) > 9 * 86_400_000) {
    return NextResponse.json({ error: "date must be YYYY-MM-DD, within the past or next week" }, { status: 400 });
  }
  try {
    const doc = await read(date);
    // No stale-while-revalidate: it hands out the old scores once more before fetching new ones.
    const share = doc.stale ? 2 : shareMs(doc.nextMs) / 1000;
    return NextResponse.json(doc, { headers: { "Cache-Control": "public, max-age=0, must-revalidate", "CDN-Cache-Control": `public, max-age=${share}` } });
  } catch (e) {
    console.error("live scores:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Live scores are unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
