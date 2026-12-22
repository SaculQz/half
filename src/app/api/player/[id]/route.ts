import { getPlayer } from "@/lib/data";
import { currentUser, handle, HttpError, isPro } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** Every number we have on a player. Part of Pro. */
export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => {
  const { id } = await params, doc = /^\d{1,9}$/.test(id) ? await getPlayer(id) : null;
  if (!doc) throw new HttpError(404, "No such player.");
  if (!isPro(await currentUser())) throw new HttpError(402, "The full profile is part of Pro.");
  return doc;
});
