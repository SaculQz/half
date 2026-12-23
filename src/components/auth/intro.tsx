"use client";
import Link from "next/link";
import { useMe } from "../me";

/* Each of these exists on the site. */
const PERKS = ["Unlimited trivia and Arcade practice", "Every past daily challenge", "Survival mode, only in Pro", "Quizzes by category, difficulty, team or era", "Deeper stats on how you play", "Three badges only Pro members can earn", "Pro avatars and profile banners"];
/** Shown once, after someone finishes setting up. Nothing here takes a payment. */
export function ProIntro({ onClose }: { onClose: () => void }) {
  const { me } = useMe();
  return (
    <div className="bg-[radial-gradient(24rem_16rem_at_50%_-10%,#c98f1f66,transparent_70%),linear-gradient(165deg,#2a1c4f,#11142c_62%)] px-6 pt-10 pb-[calc(1.500rem+env(safe-area-inset-bottom))] sm:px-9">
      <svg viewBox="0 0 96 76" width="104" className="crown-in mx-auto" aria-hidden><defs><linearGradient id="gold" x1="0" y1="0" x2=".6" y2="1"><stop stopColor="#fff3c4" /><stop offset=".45" stopColor="#ffd45c" /><stop offset="1" stopColor="#c07f12" /></linearGradient></defs><path d="M6 20l22 19L48 5l20 34 22-19-9 42H15z" fill="url(#gold)" /><path d="M16 66h64v7H16z" fill="url(#gold)" /><circle cx="48" cy="5" r="5" fill="#fff3c4" /><circle cx="6" cy="20" r="4.500" fill="#ffd45c" /><circle cx="90" cy="20" r="4.500" fill="#ffd45c" /><circle cx="48" cy="48" r="5" fill="#7d1a66" /><circle cx="30" cy="50" r="3.500" fill="#1c49b8" /><circle cx="66" cy="50" r="3.500" fill="#1c49b8" /></svg>
      <h2 className="mt-5 text-center !text-[2rem]">More games with Pro</h2>
      <p className="mt-2 text-center text-soft">{me.proOpen ? "The six daily games, your streak and your profile are free. Pro adds more ways to play. It is not on sale yet, so there is nothing to buy." : "The six daily games, your streak and your profile are free. Pro adds more ways to play."}</p>
      <ul className="mx-auto mt-6 max-w-sm space-y-2.5">{PERKS.map((x) => <li key={x} className="flex items-start gap-3 text-[16px]"><svg width="22" height="22" viewBox="0 0 22 22" className="mt-px shrink-0" aria-hidden><circle cx="11" cy="11" r="11" fill="#ffd45c" /><path d="M6.200 11.300l3.200 3.200 6.400-6.800" fill="none" stroke="#2a1c02" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg>{x}</li>)}</ul>
      <p className="mt-4 text-center text-[14px] text-dim">No ads, on Free or on Pro.</p>
      <button type="button" onClick={onClose} className="mt-6 min-h-12 w-full rounded-full bg-gradient-to-r from-[#ffe08a] to-[#e5a72c] text-[17px] font-extrabold text-[#2a1c02] transition-transform active:scale-[.98]">Continue Free</button>
      <p className="mt-3 text-center"><Link href="/pricing" onClick={onClose} className="link inline-block py-2.5 font-bold">Compare Free and Pro</Link></p>
    </div>
  );
}
