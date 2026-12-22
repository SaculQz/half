import { NextResponse, type NextRequest } from "next/server";
import { parseScoreboard } from "@/lib/live";

const URL_BASE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";

/** Proxies one day's scoreboard. Every visitor shares one upstream request per 30 seconds. */
export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") ?? "";
  const ms = Date.parse(`${date}T12:00:00Z`);
  // Only nearby dates, so the endpoint cannot be used to flood the upstream with cache misses.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(ms) || Math.abs(ms - Date.now()) > 9 * 86_400_000) {
    return NextResponse.json({ error: "date must be YYYY-MM-DD, within the past or next week" }, { status: 400 });
  }
  try {
    const res = await fetch(`${URL_BASE}?dates=${date.replaceAll("-", "")}`, { next: { revalidate: 30 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    return NextResponse.json({ fetchedAt: new Date().toISOString(), games: parseScoreboard(await res.json()) },
      { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30" } });
  } catch (e) {
    console.error("live scores:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Live scores are unavailable" }, { status: 502 });
  }
}
