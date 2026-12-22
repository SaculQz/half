import { receive } from "@/lib/billing";
import { handle, HttpError } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** Where a payment provider reports what happened. Anything without a valid signature is refused. */
export const POST = (req: Request) => handle(async () => {
  const raw = await req.text();
  if (raw.length > 20_000) throw new HttpError(413, "That request is too large.");
  return { result: await receive(raw, req.headers.get("x-billing-signature")) };
});
