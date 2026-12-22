import { accountsOn, currentUser, handle, isPro, proOpen } from "@/lib/play/server";
export const dynamic = "force-dynamic";
export const GET = () => handle(async () => {
  const u = await currentUser();
  return { accounts: accountsOn(), user: u && { name: u.username, plan: u.plan, code: u.friend_code }, proOpen: proOpen(), pro: isPro(u) };
});
