import { body, currentUser, handle, isPro, limitFor } from "@/lib/play/server";
import { analyzeTrade } from "@/lib/trade/server";
export const dynamic = "force-dynamic";
/** Works out a trade. What comes back depends on the plan the server has on record, never on what the browser says. */
export const POST = (req: Request) => handle(async () => { const user = await currentUser(); return analyzeTrade(await body(req), isPro(user), limitFor(user, "trade_teams") ?? 4); });
