import { googleOn } from "@/lib/play/server";
import { challenge, siteUrl } from "@/lib/play/oauth";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const site = siteUrl(req);
  if (!(await googleOn())) return Response.redirect(`${site}/account?problem=google`, 303);
  const to = new URL("/auth/v1/authorize", process.env.SUPABASE_URL);
  to.search = new URLSearchParams({ provider: "google", redirect_to: `${site}/api/auth/callback`, code_challenge: await challenge("/account"), code_challenge_method: "s256" }).toString();
  return new Response(null, { status: 303, headers: { Location: to.href, "Cache-Control": "no-store" } });
}
