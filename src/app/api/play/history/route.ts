import { handle, mustUser, rpc } from "@/lib/play/server";
import type { Result } from "@/lib/play/progress";
import type { State } from "@/lib/play/types";
export const dynamic = "force-dynamic";
export const GET = () => handle(async () => {
  const user = await mustUser();
  const rows = await rpc<(Result & { state: State })[]>("plays_list", { p_user: user.id });
  return rows.map(({ state, ...r }) => ({ ...r, moves: state.moves.length }));
});
