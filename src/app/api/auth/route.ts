import { clean, emailOk, passwordProblem } from "@/lib/account/rules";
import { challenge, prove, proven, siteUrl, spendProof, type Why } from "@/lib/play/oauth";
import { accountsOn, address, auth, body, forget, handle, HttpError, keep, limit, mustSession, stayFor, token, type Session } from "@/lib/play/server";
export const dynamic = "force-dynamic";
const text = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");
const MAIL = "Too many emails. Wait a few minutes and try again.";
const back = (req: Request) => `redirect_to=${encodeURIComponent(`${siteUrl(req)}/api/auth/callback`)}`;
const pkce = async (why: Why, next: unknown) => ({ code_challenge: await challenge(why, next), code_challenge_method: "s256" });

/** Asks for proof before a sensitive change: a recent reset link or fresh sign-in, or else the current password. */
async function reauth(s: Session, password: unknown) {
  if (await proven(s.profile.id)) return;
  if (!s.providers.includes("email")) throw new HttpError(403, "Confirm it is you first.");
  const p = text(password, 200);
  if (!p) throw new HttpError(403, "Enter your current password.");
  await limit("reauth", s.profile.id, 8, 900);
  const r = await auth("token?grant_type=password", { method: "POST", json: { email: s.email, password: p }, visitor: await address() });
  if (r.status === 429) throw new HttpError(429, "Too many tries. Wait a few minutes and try again.");
  if (r.status >= 500) throw new Error(`reauth: ${r.status}`);
  if (!r.ok) throw new HttpError(403, "That is not your current password.");
  await auth("logout?scope=local", { method: "POST", token: r.data.access_token });      // that session was only a check
}
/** Refuses what the auth server refuses, in words people can act on. */
function refuse(r: { status: number; data: any }, what: string): never {
  const c = r.data?.error_code;
  if (r.status === 429 || c === "over_email_send_rate_limit") throw new HttpError(429, MAIL);
  if (c === "same_password") throw new HttpError(400, "That is already your password.");
  if (c === "weak_password") throw new HttpError(400, "That password is too easy to guess. Pick another.");
  if (c === "reauthentication_needed" || c === "current_password_required") throw new HttpError(403, "Sign out, use \"Forgot password?\", and set the new one from the email.");
  if (c === "email_address_invalid" || c === "validation_failed") throw new HttpError(400, "That email address was not accepted. Check it and try again.");
  if (c === "email_address_not_authorized") throw new HttpError(503, "This site cannot send email to that address yet. Its owner needs to connect a mail service.");
  if (c === "signup_disabled" || c === "email_provider_disabled") throw new HttpError(503, "New accounts are closed right now.");
  if (c === "otp_expired") throw new HttpError(400, "That code or link has expired or was already used. Ask for a new one.");
  throw new Error(`${what}: ${r.status} ${JSON.stringify(r.data)?.slice(0, 200)}`);
}

export const POST = (req: Request) => handle(async () => {
  if (!accountsOn()) throw new HttpError(503, "Accounts are not switched on yet.");
  const b = await body<Record<string, unknown>>(req), ip = await address();

  // ---------------------------------------------------------------- signed in
  if (b.action === "signout") { const t = await token(); if (t) await auth(`logout?scope=${b.all === true ? "global" : "local"}`, { method: "POST", token: t }); await forget(); return { ok: true }; }
  if (b.action === "password") {
    const s = await mustSession(), problem = passwordProblem(text(b.password, 300));
    if (problem) throw new HttpError(400, problem);
    await reauth(s, b.current);
    const t = (await token())!, r = await auth("user", { method: "PUT", token: t, json: { password: b.password, ...(typeof b.current === "string" && b.current && { current_password: b.current }) } });
    if (!r.ok) refuse(r, "password");
    await auth("logout?scope=others", { method: "POST", token: t });                       // anyone else who was signed in is out
    await spendProof();
    return { ok: true };
  }
  if (b.action === "email") {
    const s = await mustSession(), email = text(b.email, 250).trim().toLowerCase();
    if (!emailOk(email)) throw new HttpError(400, "Enter a valid email address.");
    if (email === s.email) throw new HttpError(400, "That is already your email address.");
    await reauth(s, b.current);
    await limit("newemail", s.profile.id, 4, 3600, MAIL);
    const r = await auth(`user?${back(req)}`, { method: "PUT", token: (await token())!, json: { email, ...(await pkce("email", "/account/settings")) } });
    if (!r.ok && r.data?.error_code !== "email_exists") refuse(r, "email");
    return { ok: true };                                   // the same answer when the address belongs to somebody else
  }
  if (b.action === "delete") {
    const s = await mustSession();
    if (text(b.confirm, 40).trim().toLowerCase() !== s.profile.username.toLowerCase()) throw new HttpError(400, "Type your username exactly to confirm.");
    await reauth(s, b.current);
    const m = s.profile.membership;
    if (m && m.provider === "stripe" && !m.ends && m.status !== "expired") throw new HttpError(400, "Cancel your membership first, so you are not charged again.");
    const r = await auth(`admin/users/${s.profile.id}`, { method: "DELETE", admin: true });
    if (!r.ok) throw new Error(`delete: ${r.status}`);
    await forget();
    return { ok: true };
  }

  // ---------------------------------------------------------------- signed out
  if (b.action === "confirm") {                            // the code or the link from an email
    const type = text(b.type, 20), hash = text(b.token_hash, 200), code = text(b.code, 12).replace(/\D/g, ""), email = text(b.email, 250).trim().toLowerCase();
    if (!["signup", "email", "recovery", "email_change"].includes(type) || (!hash && (!code || !emailOk(email)))) throw new HttpError(400, "Enter the code from the email.");
    await limit("code", hash ? ip : email, hash ? 30 : 8, 900);
    const r = await auth("verify", { method: "POST", visitor: ip, json: hash ? { type, token_hash: hash } : { type, email, token: code } });
    if (!r.ok) refuse(r.status === 403 && !r.data?.error_code ? { status: 403, data: { error_code: "otp_expired" } } : r, "confirm");
    if (!r.data?.access_token) return { said: "halfway" };
    await keep(r.data);
    if (type === "recovery") await prove(r.data.user.id);
    return { said: type === "recovery" ? "newpassword" : type === "email_change" ? "email" : "done" };
  }
  const email = text(b.email, 250).trim().toLowerCase(), password = text(b.password, 300);
  if (!emailOk(email)) throw new HttpError(400, "Enter a valid email address.");
  if (b.action === "reset") {
    await limit("reset", email, 4, 3600, MAIL); await limit("resetip", ip, 15, 3600, MAIL);
    const r = await auth(`recover?${back(req)}`, { method: "POST", visitor: ip, json: { email, ...(await pkce("reset", b.next)) } });
    if (!r.ok) refuse(r, "reset");
    return { ok: true };                                   // the same answer whether or not the address has an account
  }
  if (b.action === "resend") {
    await limit("resend", email, 4, 3600, MAIL); await limit("resetip", ip, 15, 3600, MAIL);
    const r = await auth(`resend?${back(req)}`, { method: "POST", visitor: ip, json: { type: "signup", email, ...(await pkce("signin", b.next)) } });
    if (!r.ok) refuse(r, "resend");
    return { ok: true };
  }
  if (b.action === "signin") {
    await limit("signin", `${email}|${ip}`, 8, 600); await limit("signinip", ip, 40, 600); await limit("signinall", email, 60, 3600);
    const r = await auth("token?grant_type=password", { method: "POST", visitor: ip, json: { email, password } });
    if (r.status === 429) throw new HttpError(429, "Too many tries. Wait a few minutes and try again.");
    if (r.data?.error_code === "email_not_confirmed") return { confirm: true };
    if (!r.ok) throw r.status >= 500 ? new Error(`signin: ${r.status}`) : new HttpError(400, "That email and password do not match.");
    await stayFor(b.stay !== false); await keep(r.data);
    return { ok: true };
  }
  if (b.action === "signup") {
    const first = clean(b.first, 40), problem = passwordProblem(password);
    if (!first) throw new HttpError(400, "Enter your first name.");
    if (problem) throw new HttpError(400, problem);
    if (b.terms !== true) throw new HttpError(400, "Agree to the Terms and Privacy Policy to make an account.");
    await limit("signup", ip, 8, 3600, "Too many new accounts from here. Try again later.");
    const r = await auth(`signup?${back(req)}`, { method: "POST", visitor: ip, json: { email, password, data: { first_name: first }, ...(await pkce("signin", b.next)) } });
    if (r.data?.error_code === "user_already_exists") throw new HttpError(400, "There is already an account with that email. Sign in instead.");
    if (!r.ok) refuse(r, "signup");
    await stayFor(true);
    if (!r.data?.access_token) {
      // No identities means the address already has a confirmed account. If this is its password, they are simply signing in.
      if (Array.isArray(r.data?.identities) && !r.data.identities.length) {
        await limit("signin", `${email}|${ip}`, 8, 600); await limit("signinall", email, 60, 3600);
        const s = await auth("token?grant_type=password", { method: "POST", visitor: ip, json: { email, password } });
        if (s.ok && s.data?.access_token) { await keep(s.data); return { ok: true }; }
      }
      return { confirm: true };
    }
    await keep(r.data);
    return { ok: true };
  }
  throw new HttpError(400, "Unknown request.");
});
