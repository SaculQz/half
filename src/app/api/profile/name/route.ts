import { nameProblem, similar } from "@/lib/account/rules";
import { address, handle, limit, mustUser, rpc } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** Is a username free? If not, a few close ones that are. */
export const GET = (req: Request) => handle(async () => {
  const n = (new URL(req.url).searchParams.get("n") ?? "").trim().slice(0, 40), user = await mustUser(), problem = nameProblem(n);
  await limit("name", `${user.id}|${await address()}`, 120, 300, "Slow down a little, then try again.");
  const free = await rpc<string[]>("names_free", { p_user: user.id, p_names: [...(problem ? [] : [n]), ...similar(n, Date.now())] });
  return { name: n, free: !problem && free.includes(n), problem, ideas: free.filter((x) => x !== n).slice(0, 4) };
});
