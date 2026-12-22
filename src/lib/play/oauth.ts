import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

/* Sign-in links and Google go out with a one-time challenge and come back to /api/auth/callback with a code. The secret half stays in a cookie. */
const NAME = "hc_pkce";
export async function challenge(next: string): Promise<string> {
  const v = randomBytes(48).toString("base64url");
  (await cookies()).set(NAME, `${v}|${next}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "true", path: "/", maxAge: 3600 });
  return createHash("sha256").update(v).digest("base64url");
}
export async function verifier(): Promise<{ verifier: string; next: string } | null> {
  const jar = await cookies(), x = jar.get(NAME)?.value;
  if (!x) return null;
  jar.delete(NAME);
  const [v, next] = x.split("|");
  return { verifier: v, next: next?.startsWith("/account") ? next : "/account" };
}
export const siteUrl = (req: Request) => { const h = req.headers, host = h.get("x-forwarded-host") ?? h.get("host") ?? new URL(req.url).host; return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`; };
