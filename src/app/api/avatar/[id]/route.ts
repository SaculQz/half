import { accountsOn, currentUser, rpc } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** A profile picture, for its owner or for anyone if the profile is public. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, none = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!accountsOn() || !/^[0-9a-f-]{36}$/.test(id)) return none();
  try {
    const get = (v: string | null) => rpc<string | null>("avatar_get", { p_id: id, p_viewer: v });
    let x = await get(null);
    if (!x) { const u = await currentUser(); x = u && (await get(u.id)); }
    if (!x) return none();
    return new Response(Buffer.from(x, "base64"), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=604800, immutable", "Content-Security-Policy": "default-src 'none'", "Content-Disposition": "inline" } });
  } catch { return none(); }
}
