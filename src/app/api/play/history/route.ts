import { handle, mustUser, rpc } from "@/lib/play/server";
import type { Result } from "@/lib/play/progress";
import type { State } from "@/lib/play/types";
export const dynamic = "force-dynamic";
export const GET = () => handle(async () => {
  const user = await mustUser();
  const [rows, saved] = await Promise.all([rpc<(Result & { state: State })[]>("plays_list", { p_user: user.id }), rpc<Record<string, string>>("achievements_list", { p_user: user.id })]);
  return { results: rows.map(({ state, ...r }) => ({ ...r, moves: state.moves.length })), saved };
});
