import { parseRound } from "@/lib/play/rounds";
import { accountsOn, currentUser, handle, HttpError, rpc } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** How others did in the same friend round. Empty until you have finished it yourself. */
export const GET = (req: Request) => handle(async () => {
  const q = new URL(req.url).searchParams, r = parseRound(q.get("round") ?? "");
  if (!r) throw new HttpError(404, "There is no such round.");
  const user = accountsOn() ? await currentUser() : null;
  return user ? rpc("round_board", { p_user: user.id, p_mode: q.get("mode") ?? "", p_round: r.id }) : [];
});
