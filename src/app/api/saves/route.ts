import { body, handle, HttpError, limitFor, mustUser, rpc } from "@/lib/play/server";
import type { Limit } from "@/lib/plans";
export const dynamic = "force-dynamic";
const NAME = { trade: "trades", comparison: "comparisons" } as const;
export const GET = () => handle(async () => rpc("saves_list", { p_user: (await mustUser()).id }));
export const POST = (req: Request) => handle(async () => {
  const b = await body<Record<string, unknown>>(req), user = await mustUser();
  if (typeof b.remove === "string") {
    if (!/^[0-9a-f-]{36}$/.test(b.remove)) throw new HttpError(400, "That item could not be found.");
    await rpc("save_remove", { p_user: user.id, p_id: b.remove });
    return { ok: true };
  }
  const kind = b.kind as keyof typeof NAME;
  if (!Object.hasOwn(NAME, String(kind)) || typeof b.title !== "string" || typeof b.query !== "string" || !b.title.trim() || !/^[A-Za-z0-9=&,.~_%+-]{1,800}$/.test(b.query)) throw new HttpError(400, "That could not be saved.");
  if (!(await rpc<boolean>("save_add", { p_user: user.id, p_kind: kind, p_title: b.title.trim().slice(0, 200), p_query: b.query }))) {
    const n = limitFor(user, `saved_${kind}` as Limit);
    throw new HttpError(402, n ? `Free accounts can keep ${n} saved ${NAME[kind]}. Delete one, or go Pro to keep as many as you like.` : `Saved ${NAME[kind]} are part of Pro.`);
  }
  return { ok: true };
});
