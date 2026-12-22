import { body, handle, HttpError, mustUser, rpc } from "@/lib/play/server";
export const dynamic = "force-dynamic";
export const GET = () => handle(async () => rpc("favorites_list", { p_user: (await mustUser()).id }));
export const POST = (req: Request) => handle(async () => {
  const b = await body<Record<string, unknown>>(req), user = await mustUser();
  if ((b.kind !== "team" && b.kind !== "player") || !Number.isInteger(b.ref) || (b.ref as number) < 1 || (b.ref as number) > 1e9) throw new HttpError(400, "That could not be saved.");
  if (!(await rpc<boolean>("favorite_set", { p_user: user.id, p_kind: b.kind, p_ref: b.ref, p_on: b.on === true }))) throw new HttpError(400, "You can follow up to 30. Remove one first.");
  return rpc("favorites_list", { p_user: user.id });
});
