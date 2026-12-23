import type { Metadata } from "next";
import Link from "next/link";
import { Feedback } from "@/components/more/feedback";
import { PageTitle, Section } from "@/components/ui";
export const metadata: Metadata = { title: "Feedback & Support" };
const ASK: [string, React.ReactNode][] = [
  ["When do scores and forecasts update?", "Forecasts, injuries and statistics refresh about once an hour from late morning to late evening, Eastern time. A forecast can change until tip-off. After that it is locked and kept on record."],
  ["How are the win chances worked out?", <>A statistical model trained on past NBA seasons. It is wrong fairly often, and every result is kept. See <Link href="/model" className="link">how forecasts work</Link> and the <Link href="/tracker" className="link">pick history</Link>.</>],
  ["Where are my favorites and saved trades kept?", <>On this device, unless you are signed in to an account. Clearing your browser data removes them. You can also clear them in <Link href="/account/settings" className="link">Settings</Link>.</>],
  ["Why does the Trade Lab say a trade can’t be confirmed?", "Some salaries are not published reliably. When one is missing, the Trade Lab says so instead of guessing that the trade is legal."],
  ["Why can’t I open a player’s page?", "Full pages cover players with regular minutes this season. Everyone else is still listed in the Player Directory."],
];
export default function Page() {
  const email = process.env.SUPPORT_EMAIL || null, repo = process.env.FEEDBACK_REPO || "SaculQz/half";
  return (
    <div className="space-y-10"><PageTitle title="Feedback & Support" />
      <Section title="Quick answers"><div className="overflow-hidden rounded-3xl border border-line bg-panel">{ASK.map(([q, a]) => <details key={q} className="group border-t border-line first:border-0"><summary className="flex list-none items-center justify-between gap-4 px-5 py-4 text-[17px] font-bold [&::-webkit-details-marker]:hidden">{q}<span aria-hidden className="text-2xl leading-none text-dim transition-transform group-open:rotate-90">›</span></summary><p className="max-w-2xl px-5 pb-5 text-soft">{a}</p></details>)}</div></Section>
      <Section title="Send feedback"><Feedback repo={repo} email={email} /></Section>
    </div>
  );
}
