import type { ReactNode } from "react";
import { PageTitle } from "./ui";
export const Legal = ({ title, parts, children }: { title: string; parts: [string, ReactNode][]; children: ReactNode }) => (
  <article className="max-w-2xl space-y-8"><PageTitle title={title}>{children}</PageTitle><p className="text-dim">In effect from December 22, 2026.</p>{parts.map(([h, x]) => <section key={h}><h2 className="!text-xl">{h}</h2><div className="mt-2 space-y-3 text-soft">{x}</div></section>)}</article>
);
