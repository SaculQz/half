import { provider, simulate, type EventKind, type Period } from "@/lib/billing";
import { billingTest, body, handle, HttpError, mustUser } from "@/lib/play/server";
export const dynamic = "force-dynamic";
const KINDS: EventKind[] = ["started", "renewed", "payment_failed", "cancel_scheduled", "resumed", "ended"];
export const POST = (req: Request) => handle(async () => {
  const b = await body<Record<string, unknown>>(req), user = await mustUser(), p = provider();
  if (!p) throw new HttpError(503, "Pro is not on sale yet.");
  const period = b.period === "year" ? "year" : ("month" as Period), m = user.membership, live = m && user.plan === "pro" && m.status !== "expired";
  if (b.action === "checkout") { if (live && !m.ends) throw new HttpError(400, "You already have Pro."); return p.checkout(user, period); }
  if (b.action === "cancel" || b.action === "resume") { if (!live) throw new HttpError(400, "There is no membership to change."); await p.renewal(user, b.action === "resume"); return { ok: true }; }
  if (b.action === "simulate" && billingTest()) { if (!KINDS.includes(b.kind as EventKind)) throw new HttpError(400, "Unknown event."); return { result: await simulate(user, b.kind as EventKind, period) }; }
  throw new HttpError(400, "Unknown request.");
});
