import { accountsOn, billingTest, gamesPro, handle, isPro, limitsFor, prices, proOpen, session, socialOn } from "@/lib/play/server";
export const dynamic = "force-dynamic";
export const GET = () => handle(async () => {
  const [s, social] = await Promise.all([session(), socialOn()]), u = s?.profile ?? null;
  return { accounts: accountsOn(), codes: process.env.EMAIL_CODES === "true", ...social, proOpen: proOpen(), pro: isPro(u), games: gamesPro(u), limits: limitsFor(u), prices: prices(), billingTest: billingTest(),
    user: u && s && { name: u.username, shown: u.display_name ?? u.username, first: u.first_name, email: s.email, pending: s.pending, password: s.providers.includes("email"), plan: u.plan, code: u.friend_code, membership: u.membership ?? null,
      avatar: u.avatar, photo: u.avatar_id, banner: u.banner, team: u.favorite_team, open: u.is_public, boards: u.on_boards, show: u.show, prefs: u.prefs, asks: u.asks, since: u.created_at, done: Boolean(u.onboarded_at), intro: Boolean(u.pro_intro_at) } };
});
