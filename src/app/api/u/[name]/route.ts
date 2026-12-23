import { NAME } from "@/lib/account/rules";
import { etDay } from "@/lib/play/rounds";
import { progress, type Result } from "@/lib/play/progress";
import { accountsOn, handle, HttpError, rpc, type Profile } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** A public profile, holding only what its owner chose to show. A private one looks the same as one that does not exist. */
export const GET = (_: Request, { params }: { params: Promise<{ name: string }> }) => handle(async () => {
  const { name } = await params, none = () => new HttpError(404, "There is no public profile with that name.");
  if (!accountsOn() || !NAME.test(name)) throw none();
  const u = await rpc<Profile | null>("profile_public", { p_name: name });
  if (!u) throw none();
  const s = u.show, some = s.stats || s.badges || s.scores;
  const [list, saved, ranks, fav] = await Promise.all([some ? rpc<Result[]>("plays_list", { p_user: u.id }) : [], s.badges ? rpc<Record<string, string>>("achievements_list", { p_user: u.id }) : {}, s.ranks && u.on_boards ? rpc("ranks_of", { p_user: u.id }) : null, s.favorites ? rpc<{ teams: number[] }>("favorites_list", { p_user: u.id }) : null]);
  const p = some ? progress(list, etDay(), saved) : null;
  return { name: u.username, shown: u.display_name ?? u.username, avatar: u.avatar, photo: u.avatar === "photo" ? u.avatar_id : null, banner: u.banner, pro: u.plan === "pro", team: s.team ? u.favorite_team : null, since: s.since ? u.created_at.slice(0, 7) : null,
    stats: p && s.stats ? { level: p.level, streak: p.streak, best: p.best, quizzes: p.quizzes, asked: p.asked, right: p.right } : null, badges: p && s.badges ? p.badges.filter((b) => b.earned).map((b) => b.key) : null,
    scores: p && s.scores ? Object.fromEntries(Object.entries(p.modes).map(([m, x]) => [m, x.played ? x.best : null])) : null, ranks, teams: fav?.teams ?? null };
});
