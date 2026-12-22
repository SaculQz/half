import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/archivo/wdth-italic.css";
import "./globals.css";
import { TabBar, TopNav } from "@/components/nav";

export const metadata: Metadata = {
  title: { default: "Halfcourt: NBA win probabilities", template: "%s | Halfcourt" },
  description: "NBA win probabilities from a statistical model, with every factor explained and every forecast kept on record.",
};
export const viewport: Viewport = { themeColor: "#080a19", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-raised focus:rounded-lg focus:p-3">Skip to content</a>
        <header className="sticky top-0 z-30 border-b border-white/8 bg-night/85 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-8 px-4 md:h-16 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5 text-xl font-extrabold italic [font-stretch:120%] tracking-tight">
              <svg width="32" height="22" viewBox="0 0 32 22" aria-hidden><defs><linearGradient id="hc" x1="0" x2="1"><stop stopColor="#4b8bff" /><stop offset="1" stopColor="#9a6bff" /></linearGradient></defs>
                <path d="M5 1h26l-4 20H1z" fill="url(#hc)" /><path d="M18 1l-4 20" stroke="#080a19" strokeWidth="2" /><circle cx="16" cy="11" r="4" fill="#080a19" /><circle cx="16" cy="11" r="1.600" fill="#fff" /></svg>
              Halfcourt
            </Link>
            <TopNav />
          </div>
        </header>
        <main id="main" className="mx-auto max-w-6xl px-4 pt-5 pb-14 sm:px-6 md:pt-7">{children}</main>
        <footer className="border-t border-line pb-20 md:pb-0">
          <div className="mx-auto max-w-6xl px-4 py-6 text-[14px] text-dim sm:px-6">
            <p className="max-w-3xl">Forecasts are statistical estimates, not betting advice. Data from the SportsDataverse archive, ESPN and the NBA&rsquo;s official injury report. Not affiliated with or endorsed by the NBA; team names and logos belong to their owners.</p>
          </div>
        </footer>
        <TabBar />
      </body>
    </html>
  );
}
