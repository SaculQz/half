import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { billingTest, HttpError, rpc, type Profile } from "./play/server";

/*
 * Payments. The rest of the site only knows this file.
 *
 * A provider starts a checkout, then tells us what happened by sending signed events to /api/billing/webhook.
 * Membership changes only when such an event arrives and its signature is right; nothing the browser says counts.
 *
 * Only the test provider exists. It takes no card and moves no money, and it cannot run on the public site.
 * To sell memberships, add a provider here that turns its own signed messages into the BillingEvent below.
 */
export type Period = "month" | "year";
export type EventKind = "started" | "renewed" | "payment_failed" | "cancel_scheduled" | "resumed" | "ended";
export interface BillingEvent { id: string; user: string; kind: EventKind; at: string; period: Period; until: string; reference: string; test: boolean }
interface Provider {
  name: "test" | "stripe";
  /** Where to send the member to pay. */
  checkout(user: Profile, period: Period): Promise<{ url: string }>;
  /** Stop or restart renewal. The change shows up as an event. */
  renewal(user: Profile, on: boolean): Promise<void>;
  /** Checks the signature and reads the message. Throws if it is not genuine. */
  read(raw: string, signature: string | null): BillingEvent;
}

const secret = () => createHmac("sha256", "halfcourt-billing-test").update(process.env.BILLING_WEBHOOK_SECRET ?? process.env.SUPABASE_SECRET_KEY ?? "").digest();
const sign = (raw: string) => createHmac("sha256", secret()).update(raw).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const after = (p: Period) => { const d = new Date(); if (p === "year") d.setFullYear(d.getFullYear() + 1); else d.setMonth(d.getMonth() + 1); return d.toISOString(); };

const test: Provider = {
  name: "test",
  async checkout(_, period) { return { url: `/account/membership/checkout?period=${period}` }; },
  async renewal(user, on) { await simulate(user, on ? "resumed" : "cancel_scheduled"); },
  read(raw, signature) {
    if (!signature || !same(signature, sign(raw))) throw new HttpError(400, "That signature is not valid.");
    return { ...(JSON.parse(raw) as BillingEvent), test: true };
  },
};

export const provider = (): Provider | null => (billingTest() ? test : null);

/** The one door through which a membership can change. */
export async function receive(raw: string, signature: string | null): Promise<string> {
  const p = provider();
  if (!p) throw new HttpError(404, "Payments are not switched on.");
  const e = p.read(raw, signature);
  return rpc<string>("billing_apply", { p_id: e.id, p_user: e.user, p_kind: e.kind, p_test: e.test, p_at: e.at, p_period: e.period, p_until: e.until, p_reference: e.reference });
}

/** Test provider only: makes the message a real provider would send, and delivers it the same way. */
export async function simulate(user: Profile, kind: EventKind, period: Period = user.membership?.period ?? "month"): Promise<string> {
  if (!billingTest()) throw new HttpError(404, "There is no such page.");
  const raw = JSON.stringify({ id: `evt_test_${randomUUID()}`, user: user.id, kind, at: new Date().toISOString(), period, until: after(period), reference: `sub_test_${user.id}` });
  return receive(raw, sign(raw));
}
