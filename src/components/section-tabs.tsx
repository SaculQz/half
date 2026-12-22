"use client";
import { useEffect, useRef, useState } from "react";

/** Jump links that stay in view and follow the reader down the page. */
export function SectionTabs({ items }: { items: { id: string; label: string }[] }) {
  const [on, setOn] = useState(items[0]?.id);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => {
      let current = items[0]?.id;
      for (const i of items) if ((document.getElementById(i.id)?.getBoundingClientRect().top ?? 1e9) < 170) current = i.id;
      setOn(current);
    };
    update();
    addEventListener("scroll", update, { passive: true });
    return () => removeEventListener("scroll", update);
  }, [items]);
  useEffect(() => {
    const el = box.current, a = el?.querySelector<HTMLElement>("[aria-current]");
    if (el && a) el.scrollTo({ left: a.offsetLeft - (el.clientWidth - a.offsetWidth) / 2, behavior: "smooth" });
  }, [on]);
  return (
    <nav aria-label="On this page" className="sticky top-14 z-20 -mx-4 border-b border-line bg-night/90 backdrop-blur-md sm:-mx-6 md:top-16">
      <div ref={box} className="rail relative flex gap-1 px-4 py-2 sm:px-6">
        {items.map((i) => <a key={i.id} href={`#${i.id}`} aria-current={on === i.id ? "location" : undefined}
          className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold transition-colors ${on === i.id ? "bg-blue text-[#050817]" : "text-soft hover:bg-raised hover:text-ink"}`}>{i.label}</a>)}
      </div>
    </nav>
  );
}
