import type { Metadata } from "next";
import Link from "next/link";
import { Legal } from "@/components/legal";
export const metadata: Metadata = { title: "Privacy Policy" };
export default function Page() {
  return <Legal title="Privacy Policy" parts={[
    ["Without an account", <p key="a">Your favorites, saved items and game results are kept in your own browser. The site has no ads and no advertising trackers. The company that hosts it (Vercel) handles ordinary connection details such as your IP address, and team logos load from ESPN, which sees the same.</p>],
    ["With an account", <><p key="a">We keep your first name, display name, username, email address, favorite team, picture, settings, the games you play, your badges, the teams and players you follow, and the trades and comparisons you save.</p><p key="b">Your password is stored only in scrambled form by our sign-in provider, Supabase. We never see it. If you use Google or Apple, they tell us your name and email address, and never your password.</p></>],
    ["Who can see it", <><p key="a">Your profile is private unless you open it, and you choose which parts show. Your email address and first name are never shown to anyone else.</p><p key="b">Your username and daily game scores show on the leaderboards. You can leave them in <Link href="/account/settings" className="link">Settings</Link>. Friends you accept can see your username and scores.</p></>],
    ["What it is used for", <p key="a">Running your account and nothing else. We do not sell it or share it for advertising. The emails we send are about your account: confirming your address and resetting your password. Product news is sent only if you turn it on.</p>],
    ["Pictures", <p key="a">A picture you upload is cut to size and saved again without its hidden details, such as where and when it was taken.</p>],
    ["Keeping accounts safe", <p key="a">To stop password guessing we count sign-in attempts, using a scrambled version of the email and IP address that is cleared after about a day. A cookie keeps you signed in. It is needed for that, and it is not used to follow you anywhere.</p>],
    ["Deleting it", <p key="a">Deleting your account in <Link href="/account/settings" className="link">Settings</Link> removes your profile, picture, results, badges and saved items from our database right away. Backups kept by our database provider may hold a copy for a short time.</p>],
    ["Children", <p key="a">Accounts are for people 13 and older. If you believe a younger child has one, tell us and we will delete it.</p>],
    ["Contact", <p key="a">Questions and requests about your information go through <Link href="/support" className="link">Feedback &amp; Support</Link>. Do not put private details in a public report.</p>],
  ]}>What we keep, why, and how to remove it.</Legal>;
}
