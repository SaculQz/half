import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/archivo/wdth-italic.css";
import "./globals.css";
import { MeProvider } from "@/components/me";
import { AuthHost } from "@/components/auth/host";
import { AccountCorner } from "@/components/auth/menu";
import { TabBar } from "@/components/nav";

export const metadata: Metadata = {
  title: { default: "Halfcourt: NBA matchups, standings, games and hidden gems", template: "%s | Halfcourt" },
  description: "NBA win probabilities, standings, hidden gem scouting and daily NBA games, all built on real statistics.",
};
export const viewport: Viewport = { themeColor: "#080a19", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <MeProvider><AuthHost>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-raised focus:rounded-lg focus:p-3">Skip to content</a>
        <header className="sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] border-white/8 bg-night/85 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-5 px-4 lg:h-16 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5 text-xl font-extrabold italic [font-stretch:120%] tracking-tight">
              <svg width="32" height="22" viewBox="0 0 32 22" aria-hidden><defs><linearGradient id="hc" x1="0" x2="1"><stop stopColor="#4b8bff" /><stop offset="1" stopColor="#9a6bff" /></linearGradient></defs>
                <path d="M5 1h26l-4 20H1z" fill="url(#hc)" /><path d="M18 1l-4 20" stroke="#080a19" strokeWidth="2" /><circle cx="16" cy="11" r="4" fill="#080a19" /><circle cx="16" cy="11" r="1.600" fill="#fff" /></svg>
              Halfcourt
            </Link>
            <AccountCorner />
          </div>
        </header>
        <main id="main" className="mx-auto max-w-6xl px-4 pt-5 pb-10 sm:px-6 md:pt-7">{children}</main>
        <footer className="border-t border-line pb-[var(--dock)]">
          <div className="mx-auto max-w-6xl px-4 py-6 text-[13px] text-dim sm:px-6">
            <p className="max-w-3xl">Forecasts are statistical estimates, not betting advice. Data from the SportsDataverse archive, ESPN and the NBA&rsquo;s official injury report. Not affiliated with or endorsed by the NBA; team names and logos belong to their owners.</p>
            <p className="mt-3 flex gap-5"><Link href="/terms" className="link py-1">Terms</Link><Link href="/privacy" className="link py-1">Privacy</Link></p>
          </div>
        </footer>
        <TabBar />
        </AuthHost></MeProvider>
      </body>
    </html>
  );
}
