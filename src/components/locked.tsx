import Link from "next/link";
import type { ReactNode } from "react";

/** Made-up shapes. No number, name or real curve is in here, so there is nothing behind the blur to find. */
const Shapes = ({ tall }: { tall: boolean }) => (
  <div aria-hidden className="pointer-events-none select-none p-4 opacity-90 blur-[7px]">
    <div className="flex items-end justify-between"><span className="h-7 w-20 rounded-lg bg-white/80" /><span className="h-4 w-24 rounded bg-white/40" /><span className="h-7 w-20 rounded-lg bg-white/60" /></div>
    <div className="mt-3 flex h-3 gap-1"><span className="flex-1 rounded-full" style={{ background: "var(--a)" }} /><span className="flex-1 rounded-full" style={{ background: "var(--h)" }} /></div>
    <svg viewBox="0 0 300 70" className={`mt-4 w-full ${tall ? "h-40" : "h-16"}`} preserveAspectRatio="none"><path d="M0 35C25 5 50 5 75 35S125 65 150 35 200 5 225 35 275 65 300 35V70H0z" fill="var(--h)" opacity=".5" /><path d="M0 35C25 5 50 5 75 35S125 65 150 35 200 5 225 35 275 65 300 35" fill="none" stroke="var(--a)" strokeWidth="5" /></svg>
    {tall && <div className="mt-4 grid grid-cols-2 gap-4">{[0, 1, 2, 3].map((i) => <div key={i} className="rounded-xl bg-white/12 p-4"><span className="block h-4 w-1/2 rounded bg-white/50" /><span className="mt-3 block h-3 rounded-full" style={{ background: i % 2 ? "var(--h)" : "var(--a)" }} /><span className="mt-3 block h-3 w-3/4 rounded-full bg-white/30" /></div>)}</div>}
  </div>
);
const Lock = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4.500" y="10.500" width="15" height="10" rx="2.500" /><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3M12 14.500v2" /></svg>;

/** What free members see where the tracker would be. */
export const LockedTracker = ({ children, tall = false }: { children: ReactNode; tall?: boolean }) => (
  <div className="relative overflow-hidden rounded-2xl border border-violet/45 bg-[linear-gradient(130deg,#1b2a6b,#3a1c6e_60%,#5a1a55)]">
    <Shapes tall={tall} />
    <div className="absolute inset-0 grid place-items-center bg-night/45 p-3 text-center"><div className="flex flex-col items-center gap-2"><span className="grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-blue to-violet text-[#050817]"><Lock /></span><p className="max-w-sm text-[15px] leading-snug font-semibold">{children}</p>
      <Link href="/pricing" className="pointer-events-auto relative z-10 mt-1 rounded-full bg-gradient-to-r from-blue to-violet px-6 py-2.5 font-extrabold text-[#050817] transition-transform hover:scale-[1.03] active:scale-95">Unlock with Pro</Link></div></div>
  </div>
);
