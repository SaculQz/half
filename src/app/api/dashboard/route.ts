import { dashboard } from "@/lib/dashboard";
import { currentUser, handle, isPro, rpc } from "@/lib/play/server";
export const dynamic = "force-dynamic";
const ids = (x: string | null) => (x ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 30);
export const GET = (req: Request) => handle(async () => {
  const user = await currentUser(), q = new URL(req.url).searchParams;
  const fav = user ? await rpc<{ teams: number[]; players: number[] }>("favorites_list", { p_user: user.id }) : { teams: ids(q.get("teams")), players: ids(q.get("players")) };
  return dashboard(fav, isPro(user));
});
