import { withParam } from "@/lib/account/rules";
import { prove, siteUrl, verifier } from "@/lib/play/oauth";
import { accountsOn, auth, currentUser, keep } from "@/lib/play/server";
export const dynamic = "force-dynamic";
/** Google, Apple and the links in emails land here. The page they return to reads `auth` and says what happened. */
export async function GET(req: Request) {
  const site = siteUrl(req), q = new URL(req.url).searchParams, code = q.get("code"), v = await verifier(), next = v?.next ?? "/";
  const go = (said: string) => new Response(null, { status: 303, headers: { Location: `${site}${withParam(next, "auth", said)}`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  if (!accountsOn()) return go("off");
  if (!code && /confirmation link accepted/i.test(q.get("message") ?? "")) return go("halfway");
  if (q.get("error") === "access_denied" && !q.get("error_code")) return go("stopped");
  // A code means the link itself was good. Without the other half it was opened in a different browser, so the address is confirmed but nobody is signed in here.
  if (code && !v) return go("confirmed");
  if (!code || !v) return go("badlink");
  try {
    const was = v.why === "again" ? await currentUser() : null;
    const r = await auth("token?grant_type=pkce", { method: "POST", json: { auth_code: code, code_verifier: v.verifier } });
    if (!r.ok || !r.data?.access_token) return go("badlink");
    if (v.why === "again" && was?.id !== r.data.user?.id) return go("other");
    await keep(r.data);
    if (v.why === "reset" || v.why === "again") await prove(r.data.user.id);
    return go({ signin: "done", reset: "newpassword", again: "again", email: "email" }[v.why]);
  } catch (e) { console.error(e); return go("badlink"); }
}
