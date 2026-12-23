import { inside, withParam } from "@/lib/account/rules";
import { challenge, siteUrl } from "@/lib/play/oauth";
import { socialOn, stayFor } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** Off to Google or Apple. `again=1` is someone already signed in, proving it is them before a sensitive change. */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params, site = siteUrl(req), q = new URL(req.url).searchParams, next = inside(q.get("next")), on = await socialOn();
  if ((provider !== "google" && provider !== "apple") || !on[provider]) return Response.redirect(`${site}${withParam(next, "auth", "off")}`, 303);
  const again = q.get("again") === "1";
  if (!again) await stayFor(q.get("stay") !== "0");
  const to = new URL("/auth/v1/authorize", process.env.SUPABASE_URL);
  to.search = new URLSearchParams({ provider, redirect_to: `${site}/api/auth/callback`, code_challenge: await challenge(again ? "again" : "signin", next), code_challenge_method: "s256", ...(provider === "google" && { prompt: "select_account" }) }).toString();
  return new Response(null, { status: 303, headers: { Location: to.href, "Cache-Control": "no-store" } });
}
