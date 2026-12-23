import type { Metadata } from "next";
import Link from "next/link";
import { Legal } from "@/components/legal";
export const metadata: Metadata = { title: "Terms of Service" };
export default function Page() {
  return <Legal title="Terms of Service" parts={[
    ["Who can have an account", <p key="a">You need to be 13 or older. Keep one account, use an email address that is yours, and keep your password to yourself. You can use most of the site without an account.</p>],
    ["What the forecasts are", <p key="a">Win chances, projected margins and scouting scores are statistical estimates made for fun and curiosity. They are often wrong. They are not betting advice, and nothing here is an offer to bet.</p>],
    ["The games", <p key="a">Points, levels, streaks and badges have no cash value and cannot be traded or redeemed. Scores made with scripts, several accounts or other tricks can be removed, and accounts that do it can be closed.</p>],
    ["Names and pictures", <p key="a">Use a name and picture you have the right to use. Nothing hateful, sexual, threatening, or pretending to be somebody else. We can remove names and pictures that break this, and close accounts that keep doing it. What you upload stays yours; you only let us show it on the site the way your settings say.</p>],
    ["Pro", <p key="a">Pro is not on sale yet and no payment is taken. If that changes, the price and the terms will be shown before you pay for anything.</p>],
    ["Leaving", <p key="a">You can delete your account at any time in <Link href="/account/settings" className="link">Settings</Link>. We may change or close the site, or these terms. If the terms change in a way that matters, this page will say so and carry a new date.</p>],
    ["No promises", <p key="a">The site is provided as it is. Data comes from outside sources and can be late, wrong or missing. As far as the law allows, we are not responsible for losses that come from relying on it.</p>],
    ["The NBA", <p key="a">Halfcourt is not affiliated with or endorsed by the NBA or its teams. Team names and logos belong to their owners.</p>],
    ["Contact", <p key="a">Questions go through <Link href="/support" className="link">Feedback &amp; Support</Link>.</p>],
  ]}>The short version: be decent, do not cheat, and do not bet on it.</Legal>;
}
