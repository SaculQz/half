import { handle, HttpError, importRounds, limit, mustUser, rpc } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** What somebody did as a guest on this device: rounds, followed teams and players, saved trades and comparisons. */
export const POST = (req: Request) => handle(async () => {
  const o = req.headers.get("origin");
  if (o && new URL(o).host !== (req.headers.get("x-forwarded-host") ?? req.headers.get("host"))) throw new HttpError(403, "Requests from other sites are not accepted.");
  const text = await req.text(), user = await mustUser();
  if (text.length > 300_000) throw new HttpError(413, "There is too much saved here to bring over.");
  await limit("import", user.id, 6, 3600);
  let b: any; try { b = JSON.parse(text); } catch { throw new HttpError(400, "That request could not be read."); }
  const rounds = await importRounds(user, b?.open, b?.at);
  const ids = (x: unknown, max: number) => (Array.isArray(x) ? x.filter((n) => Number.isInteger(n) && n > 0 && n <= max).slice(0, 30) : []);
  let kept = 0;
  for (const [kind, list] of [["team", ids(b?.teams, 30)], ["player", ids(b?.players, 1e9)]] as const) for (const ref of list) if (await rpc<boolean>("favorite_set", { p_user: user.id, p_kind: kind, p_ref: ref, p_on: true })) kept++;
  for (const s of (Array.isArray(b?.saves) ? b.saves : []).slice(0, 40)) if (["trade", "comparison"].includes(s?.kind) && typeof s.title === "string" && s.title.trim() && typeof s.query === "string" && /^[A-Za-z0-9=&,.~_%+-]{1,800}$/.test(s.query)) if (await rpc<boolean>("save_add", { p_user: user.id, p_kind: s.kind, p_title: s.title.trim().slice(0, 200), p_query: s.query })) kept++;
  return { rounds, kept };
});
