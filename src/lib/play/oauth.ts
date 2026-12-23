import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { inside } from "../account/rules";
import { cookie } from "./server";

/* Email links and Google or Apple go out with a one-time challenge and come back to /api/auth/callback with a code. The secret half stays in a cookie. */
export type Why = "signin" | "reset" | "again" | "email";
const NAME = "hc_pkce", PROOF = "hc_proof";
export async function challenge(why: Why, next: unknown): Promise<string> {
  const v = randomBytes(48).toString("base64url");
  (await cookies()).set(NAME, Buffer.from(JSON.stringify([v, why, inside(next)])).toString("base64url"), { ...cookie, maxAge: 3600 });
  return createHash("sha256").update(v).digest("base64url");
}
export async function verifier(): Promise<{ verifier: string; why: Why; next: string } | null> {
  const jar = await cookies(), x = jar.get(NAME)?.value;
  if (!x) return null;
  jar.delete(NAME);
  try { const [v, why, next] = JSON.parse(Buffer.from(x, "base64url").toString()); return { verifier: v, why, next: inside(next) }; } catch { return null; }
}

/* A note, signed by this server and good for ten minutes, that this person has just proved who they are: by a reset link, a password, or signing in again. */
const sign = (s: string) => createHmac("sha256", createHash("sha256").update(`proof|${process.env.SUPABASE_SECRET_KEY}`).digest()).update(s).digest("base64url");
export async function prove(user: string) { const s = `${user}.${Date.now() + 600_000}`; (await cookies()).set(PROOF, `${s}.${sign(s)}`, { ...cookie, maxAge: 600 }); }
export async function proven(user: string): Promise<boolean> {
  const [id, until, mac] = ((await cookies()).get(PROOF)?.value ?? "").split(".");
  if (id !== user || !mac || !(Number(until) > Date.now())) return false;
  const a = Buffer.from(mac), b = Buffer.from(sign(`${id}.${until}`));
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function spendProof() { (await cookies()).delete(PROOF); }

export const siteUrl = (req: Request) => { const h = req.headers, host = h.get("x-forwarded-host") ?? h.get("host") ?? new URL(req.url).host; return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`; };
