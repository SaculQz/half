import { body, currentUser, handle, isPro } from "@/lib/play/server";
import { analyzeTrade } from "@/lib/trade/server";
export const dynamic = "force-dynamic";
/** Works out a trade. What comes back depends on the plan the server has on record, never on what the browser says. */
export const POST = (req: Request) => handle(async () => analyzeTrade(await body(req), isPro(await currentUser())));
