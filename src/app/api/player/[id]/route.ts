import { getPlayer } from "@/lib/data";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = /^\d{1,9}$/.test(id) ? await getPlayer(id) : null;
  if (!doc) return Response.json({ error: "No such player" }, { status: 404 });
  return Response.json(doc, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } });
}
