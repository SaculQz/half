import { accountsOn, auth, keep } from "@/lib/play/server";
import { siteUrl, verifier } from "@/lib/play/oauth";
export const dynamic = "force-dynamic";
/** Google sign-in and password reset links land here. */
export async function GET(req: Request) {
  const site = siteUrl(req), go = (p: string) => new Response(null, { status: 303, headers: { Location: `${site}${p}`, "Cache-Control": "no-store" } });
  const code = new URL(req.url).searchParams.get("code"), v = await verifier();
  if (!accountsOn() || !code || !v) return go("/account?problem=link");
  try {
    const r = await auth("token?grant_type=pkce", { method: "POST", json: { auth_code: code, code_verifier: v.verifier } });
    if (!r.ok || !r.data?.access_token) return go("/account?problem=link");
    await keep(r.data);
    return go(v.next);
  } catch { return go("/account?problem=link"); }
}
