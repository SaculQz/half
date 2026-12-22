import { accountsOn, billingTest, currentUser, googleOn, handle, isPro, limitsFor, prices, proOpen } from "@/lib/play/server";
export const dynamic = "force-dynamic";
export const GET = () => handle(async () => {
  const [u, google] = await Promise.all([currentUser(), googleOn()]);
  return { accounts: accountsOn(), google, user: u && { name: u.username, plan: u.plan, code: u.friend_code, membership: u.membership ?? null }, proOpen: proOpen(), pro: isPro(u), limits: limitsFor(u), prices: prices(), billingTest: billingTest() };
});
