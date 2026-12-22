"use client";
import { useState } from "react";
import { INFO, newSeed, parseRound, roundId } from "@/lib/play/rounds";
import type { Mode, View } from "@/lib/play/types";

const SQUARE = { hit: "🟩", part: "🟨", miss: "🟥" };
export const shareText = (mode: Mode, round: string, v: View, streak: number) => {
  const d = parseRound(round)?.day;
  const row = mode === "grid" ? [0, 3, 6].map((i) => v.marks.slice(i, i + 3).map((m) => SQUARE[m]).join("")).join("\n") : v.marks.map((m) => SQUARE[m]).join("");
  return `Halfcourt ${INFO[mode].name}${d ? `, ${new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(d))}` : ""}\n${v.summary}, ${v.score} points\n${row}${streak > 1 ? `\n${streak}-day streak` : ""}`;
};

/** Draws the result card. It shows marks only, never an answer. */
async function card(mode: Mode, round: string, v: View, streak: number, who: string | undefined): Promise<Blob> {
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1080;
  const g = c.getContext("2d")!, i = INFO[mode], d = parseRound(round)?.day;
  await document.fonts.ready;
  const F = `"Archivo Variable", Arial, sans-serif`;
  const bg = g.createLinearGradient(0, 0, 1080, 1080); bg.addColorStop(0, i.deep); bg.addColorStop(1, "#080a19"); g.fillStyle = bg; g.fillRect(0, 0, 1080, 1080);
  g.strokeStyle = "rgba(255,255,255,.09)"; g.lineWidth = 6; g.beginPath(); g.arc(1080, 1080, 520, 0, 7); g.stroke(); g.beginPath(); g.arc(1080, 1080, 180, 0, 7); g.stroke();
  g.fillStyle = "#fff"; g.font = `italic 800 46px ${F}`; g.fillText("Halfcourt", 80, 124);
  g.fillStyle = i.color; g.font = `800 84px ${F}`; g.fillText(i.name, 80, 262);
  g.fillStyle = "rgba(255,255,255,.75)"; g.font = `500 38px ${F}`; g.fillText([d && new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(d)), who].filter(Boolean).join(", "), 80, 322);
  g.fillStyle = "#fff"; g.font = `italic 850 300px ${F}`; g.fillText(String(v.score), 68, 640);
  g.font = `600 48px ${F}`; g.fillText(v.summary, 80, 726);
  const col = { hit: "#3fd98a", part: "#ffbf4d", miss: "#cf3247" }, grid = mode === "grid", n = v.marks.length, s = grid ? 74 : Math.min(84, (920 - (Math.min(n, 10) - 1) * 14) / Math.min(n, 10));
  v.marks.forEach((m, k) => { const per = grid ? 3 : 10, x = 80 + (k % per) * (s + 14), y = 780 + Math.floor(k / per) * (s + 12); g.fillStyle = col[m]; g.beginPath(); g.roundRect(x, y, s, s, 16); g.fill(); });
  if (streak > 1) { g.fillStyle = i.color; g.font = `italic 850 64px ${F}`; g.textAlign = "right"; g.fillText(`${streak}-day streak`, 1000, 124); }
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no image"))), "image/png"));
}

const btn = "rounded-full px-5 py-3 font-bold transition-transform active:scale-95";
export function ShareRow({ mode, round, view, streak, who, onNote }: { mode: Mode; round: string; view: View; streak: number; who?: string; onNote: (s: string) => void }) {
  const [busy, setBusy] = useState(false);
  const text = shareText(mode, round, view, streak), link = `${location.origin}/play/${mode}`;
  const copy = async (s: string, done: string) => { try { await navigator.clipboard.writeText(s); onNote(done); } catch { onNote("Copying is blocked in this browser."); } };
  const image = async () => {
    setBusy(true);
    try {
      const b = await card(mode, round, view, streak, who), file = new File([b], `halfcourt-${mode}.png`, { type: "image/png" });
      if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: `${text}\n${link}` });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); onNote("Image saved."); }
    } catch (e) { if ((e as Error).name !== "AbortError") onNote("The image could not be made here. Copy the text instead."); } finally { setBusy(false); }
  };
  // A finished daily cannot be replayed, so a friend is sent today's daily. Other rounds are sent exactly as played.
  const day = parseRound(round)?.day;
  const dare = `${location.origin}/play/${mode}?${day ? `d=${day}` : `r=${round}`}&beat=${view.score}`;
  const challenge = async () => { const t = `I scored ${view.score} in ${INFO[mode].name} on Halfcourt. Beat that:`; if (matchMedia("(pointer: coarse)").matches && navigator.share) { try { await navigator.share({ text: t, url: dare }); } catch { /* closed the share sheet */ } } else await copy(`${t} ${dare}`, "Challenge link copied. Send it to a friend."); };
  return (
    <div className="flex flex-wrap gap-2.5">
      <button type="button" disabled={busy} onClick={() => void image()} className={`${btn} bg-white text-[#0a0d20] hover:scale-105 disabled:opacity-60`}>Share card</button>
      <button type="button" onClick={() => void copy(`${text}\n${link}`, "Result copied.")} className={`${btn} bg-white/15 hover:bg-white/25`}>Copy result</button>
      <button type="button" onClick={() => void challenge()} className={`${btn} bg-white/15 hover:bg-white/25`}>Challenge a friend</button>
    </div>
  );
}
export const freshRound = () => roundId(newSeed());
