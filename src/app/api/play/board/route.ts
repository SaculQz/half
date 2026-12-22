import { addDays, etDay } from "@/lib/play/rounds";
import { accountsOn, currentUser, handle, HttpError, rpc } from "@/lib/play/server";
import { MODES } from "@/lib/play/types";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => handle(async () => {
  if (!accountsOn()) return { off: true };
  const q = new URL(req.url).searchParams, range = q.get("range") ?? "day", mode = q.get("mode"), friends = q.get("friends") === "1";
  if (!["day", "week", "all"].includes(range) || (mode && !(MODES as readonly string[]).includes(mode))) throw new HttpError(400, "Unknown leaderboard.");
  const today = etDay(), monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const user = await currentUser();
  if (friends && !user) throw new HttpError(401, "Sign in to see your friends.");
  return rpc("leaderboard", { p_from: range === "day" ? today : range === "week" ? monday : "2026-01-01", p_to: today, p_mode: mode || null, p_viewer: user?.id ?? null, p_friends: friends });
});
