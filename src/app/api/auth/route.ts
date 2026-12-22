import { challenge, siteUrl } from "@/lib/play/oauth";
import { accountsOn, auth, body, forget, handle, HttpError, keep, mustUser, rpc, token } from "@/lib/play/server";
export const dynamic = "force-dynamic";
const BLOCKED = /admin|moderator|halfcourt|support|official|fuck|shit|cunt|nigg|fag|rape|nazi|hitler|porn|bitch|whore|slut/i;
function checkName(name: string) {
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) throw new HttpError(400, "Pick a name of 3 to 16 letters, numbers or underscores.");
  if (BLOCKED.test(name)) throw new HttpError(400, "That name is not available. Pick another.");
}
const text = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");

export const POST = (req: Request) => handle(async () => {
  if (!accountsOn()) throw new HttpError(503, "Accounts are not switched on yet.");
  const b = await body<Record<string, unknown>>(req);
  if (b.action === "signout") { const t = await token(); if (t) await auth("logout", { method: "POST", token: t }); await forget(); return { ok: true }; }
  if (b.action === "delete") { const u = await mustUser(); const r = await auth(`admin/users/${u.id}`, { method: "DELETE", admin: true }); if (!r.ok) throw new Error(`delete: ${r.status}`); await forget(); return { ok: true }; }
  if (b.action === "rename") {
    const u = await mustUser(), name = text(b.name, 40).trim();
    checkName(name);
    if (!(await rpc<boolean>("profile_rename", { p_user: u.id, p_name: name }))) throw new HttpError(400, "That name is taken. Pick another.");
    return { ok: true };
  }
  if (b.action === "password") {
    await mustUser();
    const password = text(b.password, 200);
    if (password.length < 8) throw new HttpError(400, "Use a password of at least 8 characters.");
    const r = await auth("user", { method: "PUT", token: (await token())!, json: { password } });
    if (r.data?.error_code === "same_password") throw new HttpError(400, "That is already your password.");
    if (r.data?.error_code === "weak_password") throw new HttpError(400, "That password is too easy to guess. Pick another.");
    if (r.data?.error_code === "reauthentication_needed") throw new HttpError(400, "Sign out, use \"Forgot your password?\", and set the new one from the email.");
    if (!r.ok) throw new Error(`password: ${r.status}`);
    return { ok: true };
  }
  const email = text(b.email, 200).trim().toLowerCase(), password = text(b.password, 200);
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
  if (b.action === "reset") {
    const r = await auth(`recover?redirect_to=${encodeURIComponent(`${siteUrl(req)}/api/auth/callback`)}`, { method: "POST", json: { email, code_challenge: await challenge("/account?reset=1"), code_challenge_method: "s256" } });
    if (r.status === 429) throw new HttpError(429, "Too many emails. Wait a few minutes and try again.");
    if (r.status >= 500) throw new Error(`reset: ${r.status}`);
    return { ok: true };                                   // the same answer whether or not the address has an account
  }
  if (b.action === "signin") {
    const r = await auth("token?grant_type=password", { method: "POST", json: { email, password } });
    if (r.status === 429) throw new HttpError(429, "Too many tries. Wait a few minutes and try again.");
    if (r.data?.error_code === "email_not_confirmed") throw new HttpError(400, "Open the link in the confirmation email first, then sign in.");
    if (!r.ok) throw r.status >= 500 ? new Error(`signin: ${r.status}`) : new HttpError(400, "That email and password do not match.");
    await keep(r.data);
    return { ok: true };
  }
  if (b.action === "signup") {
    const name = text(b.name, 40).trim();
    checkName(name);
    if (password.length < 8) throw new HttpError(400, "Use a password of at least 8 characters.");
    if (b.age !== true) throw new HttpError(400, "You need to be 13 or older to make an account.");
    if (await rpc<boolean>("name_taken", { p_name: name })) throw new HttpError(400, "That name is taken. Pick another.");
    const r = await auth("signup", { method: "POST", json: { email, password, data: { username: name } } });
    if (r.status === 429) throw new HttpError(429, "Too many new accounts right now. Try again in a few minutes.");
    if (r.data?.error_code === "user_already_exists") throw new HttpError(400, "There is already an account with that email. Sign in instead.");
    if (r.data?.error_code === "weak_password") throw new HttpError(400, "That password is too easy to guess. Pick another.");
    if (!r.ok) throw new Error(`signup: ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
    if (!r.data?.access_token) return { ok: true, confirm: true };
    await keep(r.data);
    await rpc("profile_create", { p_user: r.data.user.id, p_name: name });
    return { ok: true };
  }
  throw new HttpError(400, "Unknown request.");
});
