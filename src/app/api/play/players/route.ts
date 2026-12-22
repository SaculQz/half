import { bank } from "@/lib/play/server";
/** Every name the guessing games accept, best known first. The years tell apart players who share a name. */
export async function GET() {
  const b = await bank();
  return Response.json(b.players.map((p) => [p.id, p.n, p.a, p.b]), { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
