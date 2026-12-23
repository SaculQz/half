import { AVATARS, BANNERS, clean, lookOf, nameProblem, PREFS, SHOW, shownProblem, similar, switches } from "@/lib/account/rules";
import { body, handle, gamesPro, HttpError, limit, mustUser, rpc } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** Where the member stands on the leaderboards. */
export const GET = () => handle(async () => rpc("ranks_of", { p_user: (await mustUser()).id }));
/** Changes the signed-in member's own profile. The database refuses any field that is not listed there. */
export const POST = (req: Request) => handle(async () => {
  const b = await body<Record<string, unknown>>(req), user = await mustUser(), x: Record<string, unknown> = {};
  await limit("profile", user.id, 60, 600, "That is a lot of changes. Wait a few minutes and try again.");
  if (b.username !== undefined) { const n = clean(b.username, 40), p = nameProblem(n); if (p) throw new HttpError(400, p); x.username = n; }
  if (b.display !== undefined) { const n = clean(b.display, 30), p = shownProblem(n); if (p) throw new HttpError(400, p); x.display_name = n; }
  if (b.first !== undefined) { const n = clean(b.first, 40); if (!n) throw new HttpError(400, "Enter your first name."); x.first_name = n; }
  if (b.team !== undefined) { if (b.team !== null && !(Number.isInteger(b.team) && (b.team as number) >= 1 && (b.team as number) <= 30)) throw new HttpError(400, "Pick one of the 30 teams."); x.favorite_team = b.team; }
  for (const [k, list] of [["avatar", AVATARS], ["banner", BANNERS]] as const) if (b[k] !== undefined) {
    const l = lookOf(list, b[k]);
    if (!l && !(k === "avatar" && b[k] === "photo")) throw new HttpError(400, "That choice does not exist.");
    if (l?.pro && !gamesPro(user)) throw new HttpError(402, `${l.name} is part of Pro.`);
    x[k] = b[k];
  }
  if (typeof b.open === "boolean") x.is_public = b.open;
  if (typeof b.boards === "boolean") x.on_boards = b.boards;
  if (b.show !== undefined) x.show = switches(b.show, SHOW);
  if (b.prefs !== undefined) x.prefs = switches(b.prefs, PREFS);
  if (b.done === true) x.onboarded = true;
  if (b.intro === true) x.intro = true;
  if (!Object.keys(x).length) throw new HttpError(400, "Nothing to change.");
  const r = await rpc<string>("profile_update", { p_user: user.id, p_changes: x });
  if (r === "taken") return Response.json({ error: "That username is taken.", ideas: (await rpc<string[]>("names_free", { p_user: user.id, p_names: similar(String(x.username), Date.now()) })).slice(0, 4) }, { status: 409 });
  if (r !== "ok") throw new HttpError(400, "Upload a picture first.");
  if (x.favorite_team) await rpc("favorite_set", { p_user: user.id, p_kind: "team", p_ref: x.favorite_team, p_on: true });
  return { ok: true };
});
