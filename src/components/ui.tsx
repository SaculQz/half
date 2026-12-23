import Link from "next/link";
import type { ReactNode } from "react";

export function Section({ id, title, note, children, action }: { id?: string; title: string; note?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section id={id} className="min-w-0">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="max-w-2xl"><h2>{title}</h2>{note && <p className="mt-1 text-[15px] text-dim">{note}</p>}</div>
        {action}
      </div>
      {children}
    </section>
  );
}

export const Panel = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-2xl border border-line bg-panel ${className}`}>{children}</div>
);

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-panel px-5 py-7">
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-xl text-soft">{children}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="group" aria-label={label} className="rail inline-flex max-w-full rounded-full bg-panel p-1 ring-1 ring-line">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={`shrink-0 rounded-full px-3.5 py-2 text-[15px] font-semibold whitespace-nowrap transition-colors sm:px-4 ${o.value === value ? "bg-blue text-[#050817]" : "text-soft hover:text-ink"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const STATUS: Record<string, string> = {
  Out: "text-bad", Doubtful: "text-bad", Questionable: "text-warn", "Day-To-Day": "text-warn", Probable: "text-good", Available: "text-good",
};
export const statusColor = (s: string) => STATUS[s] ?? "text-soft";
export const Status = ({ status }: { status: string }) => <span className={`font-semibold ${statusColor(status)}`}>{status}</span>;

export function Outcome({ correct, children }: { correct: boolean; children?: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${correct ? "text-good" : "text-bad"}`}>
      <span aria-hidden>{correct ? "✓" : "✕"}</span>{children ?? (correct ? "Correct" : "Missed")}
    </span>
  );
}

/** Results oldest to newest, so the most recent game is always on the right. */
export function Form({ games, size = "md", wrap = false }: { games: boolean[]; size?: "xs" | "sm" | "md"; wrap?: boolean }) {
  if (!games.length) return <span className="text-sm text-dim">No games yet</span>;
  return (
    <span className={`inline-flex gap-0.5 sm:gap-1 ${wrap ? "flex-wrap" : ""}`} role="img" aria-label={`Last ${games.length} games, oldest first: ${games.map((w) => (w ? "win" : "loss")).join(", ")}`}>
      {games.map((w, i) => (
        <span key={i} aria-hidden className={`grid place-items-center rounded-[5px] font-bold text-white ${size === "xs" ? "h-3.5 w-3.5 text-[9px] min-[375px]:h-4 min-[375px]:w-4 min-[375px]:text-[10px] sm:h-[22px] sm:w-[22px] sm:text-[12px]" : size === "sm" ? "h-[18px] w-[18px] text-[11px] sm:h-5 sm:w-5 sm:text-[12px]" : "h-[18px] w-[18px] text-[11px] sm:h-6 sm:w-6 sm:text-[13px]"} ${w ? "bg-win" : "bg-loss"}`}>{w ? "W" : "L"}</span>
      ))}
    </span>
  );
}

export const Back = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="inline-flex items-center gap-2 rounded-full bg-night/60 px-4 py-2 text-[15px] font-semibold text-ink ring-1 ring-white/15 hover:bg-raised"><span aria-hidden>‹</span>{children}</Link>
);

export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <div className="text-[15px] text-soft">{label}</div>
      <div className="score mt-2 text-4xl sm:text-5xl">{value}</div>
      {note && <div className="mt-2 text-[15px] text-dim">{note}</div>}
    </div>
  );
}

export function PageTitle({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div className="max-w-2xl"><h1>{title}</h1>{children && <p className="mt-2 text-lg text-soft">{children}</p>}</div>{aside}
    </div>
  );
}
