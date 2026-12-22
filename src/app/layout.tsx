import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";
import { Nav } from "@/components/nav";

export const metadata: Metadata = {
  title: { default: "Halfcourt: NBA win probabilities", template: "%s | Halfcourt" },
  description: "NBA win probabilities from a statistical model, with every factor explained and every forecast kept on record.",
};
export const viewport: Viewport = { themeColor: "#000000" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-raised focus:p-3">Skip to content</a>
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-6xl flex-col px-4 sm:flex-row sm:items-center sm:gap-10 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5 pt-3 text-[1.0625rem] font-[680] [font-stretch:118%] sm:py-3">
              <svg width="26" height="18" viewBox="0 0 26 18" aria-hidden><g fill="none" stroke="currentColor" strokeWidth="1.6">
                <rect x=".8" y=".8" width="24.4" height="16.4" /><path d="M13 .8v16.4" /><circle cx="13" cy="9" r="3.6" stroke="var(--color-turf)" /></g></svg>
              Halfcourt
            </Link>
            <Nav />
          </div>
        </header>
        <main id="main" className="mx-auto max-w-6xl px-4 pt-8 pb-16 sm:px-6">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 py-6 text-[13px] text-dim sm:px-6">
            <p className="max-w-3xl">Forecasts are statistical estimates, not betting advice. Data from the SportsDataverse archive, ESPN and the NBA&rsquo;s official injury report. Not affiliated with or endorsed by the NBA; team names and logos belong to their owners.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
