import { body, handle, HttpError, mustUser, rpc } from "@/lib/play/server";
export const dynamic = "force-dynamic";
export const GET = () => handle(async () => rpc("friends_list", { p_user: (await mustUser()).id }));
const SAY: Record<string, string> = { unknown: "No player has that code. Check it and try again.", self: "That is your own code.", already: "You have already asked them.", full: "You have too many open requests." };
export const POST = (req: Request) => handle(async () => {
  const user = await mustUser(), b = await body<{ code?: unknown; name?: unknown; accept?: unknown }>(req);
  if (typeof b.code === "string") { const r = await rpc<string>("friend_add", { p_user: user.id, p_code: b.code.slice(0, 20) }); if (SAY[r]) throw new HttpError(400, SAY[r]); return { result: r }; }
  if (typeof b.name === "string") { await rpc("friend_answer", { p_user: user.id, p_name: b.name.slice(0, 16), p_accept: b.accept === true }); return { result: "ok" }; }
  throw new HttpError(400, "Nothing to do.");
});
