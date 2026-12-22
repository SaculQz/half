import Link from "next/link";
import type { ReactNode } from "react";

export function Section({ title, note, children, action }: { title: string; note?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="border-t border-line pt-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="max-w-2xl">
          <h2>{title}</h2>
          {note && <p className="mt-1 text-sm text-dim">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border border-dashed border-rule px-5 py-8">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 max-w-xl text-sm text-soft">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div>
      <div className="text-[13px] text-dim">{label}</div>
      <div className="figure mt-0.5 text-[1.75rem] leading-tight">{value}</div>
      {note && <div className="mt-0.5 text-[13px] text-dim">{note}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex border border-line">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={`px-3 py-1.5 text-sm ${o.value === value ? "bg-raised text-ink shadow-[inset_0_-2px_0_var(--color-turf)]" : "text-dim hover:text-ink"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const STATUS: Record<string, string> = {
  Out: "text-miss", Doubtful: "text-miss", Questionable: "text-warn", "Day-To-Day": "text-warn", Probable: "text-soft", Available: "text-soft",
};
export const Status = ({ status }: { status: string }) => <span className={`font-medium ${STATUS[status] ?? "text-soft"}`}>{status}</span>;

export function Outcome({ correct }: { correct: boolean }) {
  return correct
    ? <span className="whitespace-nowrap text-turf"><span aria-hidden>✓</span> Correct</span>
    : <span className="whitespace-nowrap text-miss"><span aria-hidden>✕</span> Missed</span>;
}

export const Back = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="text-sm text-dim hover:text-ink"><span aria-hidden>‹ </span>{children}</Link>
);
