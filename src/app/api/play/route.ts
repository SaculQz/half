import { body, handle, playRound } from "@/lib/play/server";
export const dynamic = "force-dynamic";
export const POST = (req: Request) => handle(async () => playRound(await body(req)));
