"use client";
import Link from "next/link";
import { day } from "@/lib/format";
import { useMe } from "../me";
import { Section } from "../ui";
import { useSaves, type SaveKind } from "../use-saves";

const KINDS: { kind: SaveKind; title: string; path: string; empty: string; go: string }[] = [
  { kind: "trade", title: "Trades", path: "/trade", empty: "No saved trades yet.", go: "Open the Trade Lab" },
  { kind: "comparison", title: "Player comparisons", path: "/compare", empty: "No saved comparisons yet.", go: "Compare players" },
];
function List({ kind, title, path, empty, go }: (typeof KINDS)[number]) {
  const { items, remove, error, onDevice } = useSaves(kind), { me } = useMe(), n = me.limits[`saved_${kind}`];
  return (
    <Section title={title} note={onDevice ? "Kept on this device." : n === null ? undefined : `${items?.length ?? 0} of ${n} used.`}>
      {error && <p className="mb-3 text-warn">{error}</p>}
      {!items ? <div className="skeleton h-20" /> : !items.length ? <p className="rounded-2xl border border-line bg-panel p-5 text-soft">{empty} <Link href={path} className="link">{go}</Link></p>
        : <ul className="grid gap-3 sm:grid-cols-2">{items.map((s) => <li key={s.id} className="flex items-center gap-2 rounded-2xl border border-line bg-panel p-2 pl-4"><Link href={`${path}?${s.query}`} className="min-w-0 flex-1 py-2 hover:text-blue"><span className="block truncate font-bold">{s.title}</span><span className="text-[14px] text-dim">{day(s.at)}</span></Link><button type="button" aria-label={`Delete ${s.title}`} onClick={() => void remove(s.id)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-raised">✕</button></li>)}</ul>}
    </Section>
  );
}
export const SavedItems = () => <div className="space-y-10">{KINDS.map((k) => <List key={k.kind} {...k} />)}</div>;
