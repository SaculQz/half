import { readFile } from "node:fs/promises";
import path from "node:path";
import { SIMULATOR } from "@/lib/features";
import { getMeta } from "@/lib/data";
import { currentUser, handle, HttpError, limitFor } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** Past seasons. How far back depends on the plan. */
export const GET = (_: Request, { params }: { params: Promise<{ file: string }> }) => handle(async () => {
  if (!SIMULATOR) throw new HttpError(404, "There is no such page.");
  const { file } = await params, y = /^players-(\d{4})$/.exec(file)?.[1];
  if (!y && file !== "teams") throw new HttpError(404, "There is no such season.");
  const [{ season }, user] = await Promise.all([getMeta(), currentUser()]), back = limitFor(user, "past_seasons"), first = back === null ? 0 : season - back + 1;
  if (y && Number(y) < first) throw new HttpError(402, "Seasons this far back are part of Pro.");
  let d: unknown;
  try { d = JSON.parse(await readFile(path.join(process.cwd(), "data", "history", `${file}.json`), "utf8")); } catch { throw new HttpError(404, "There is no such season."); }
  return y ? d : (d as { y: number }[]).filter((t) => t.y >= first);
});
