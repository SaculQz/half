import { gamesPro, handle, mustUser, rpc } from "@/lib/play/server";
import { deep } from "@/lib/play/deep";
import { progress, type Result } from "@/lib/play/progress";
import { etDay } from "@/lib/play/rounds";
import type { State } from "@/lib/play/types";
export const dynamic = "force-dynamic";
const LATEST = 10;
/** Totals for everyone. Free members get their latest rounds; the full history and the deeper stats are only sent to Pro. */
export const GET = () => handle(async () => {
  const user = await mustUser(), pro = gamesPro(user), today = etDay();
  const [rows, saved] = await Promise.all([rpc<(Result & { state: State })[]>("plays_list", { p_user: user.id }), rpc<Record<string, string>>("achievements_list", { p_user: user.id })]);
  const all: Result[] = rows.map(({ state, ...r }) => ({ ...r, moves: state.moves.length }));
  return { day: today, total: all.length, results: pro ? all : all.filter((r, i) => i < LATEST || r.day === today), progress: progress(all, today, saved), deep: pro ? deep(all, today, saved) : null };
});
