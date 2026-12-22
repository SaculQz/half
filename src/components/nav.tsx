"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [["/", "Games"], ["/teams", "Teams"], ["/tracker", "Track record"], ["/model", "The model"]] as const;

export function Nav() {
  const path = usePathname();
  const on = (h: string) => (h === "/" ? path === "/" || path.startsWith("/games") : path.startsWith(h));
  return (
    <nav aria-label="Main" className="-mx-4 flex gap-1 overflow-x-auto px-2 sm:mx-0 sm:px-0">
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={on(href) ? "page" : undefined}
          className={`px-2.5 py-3 text-sm whitespace-nowrap sm:px-3 ${on(href) ? "text-ink shadow-[inset_0_-2px_0_var(--color-turf)]" : "text-soft hover:text-ink"}`}>{label}</Link>
      ))}
    </nav>
  );
}
