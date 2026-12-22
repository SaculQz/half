import "server-only";
import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import type { PlayerDoc } from "./gems";
import { PARTS } from "./gems";
import type { Team } from "./types";
import { day, ordinal, seasonLabel, signed } from "./format";

/** The built-in PDF fonts know Western European letters only. */
export const latin = (s: string) => s.replace(/[−–]/g, "-").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/đ/g, "d").replace(/Đ/g, "D").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "?");
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const wrap = (s: string, f: PDFFont, size: number, w: number) => { const out: string[] = []; let line = ""; for (const x of latin(s).split(" ")) { const t = line ? `${line} ${x}` : x; if (f.widthOfTextAtSize(t, size) > w && line) { out.push(line); line = x; } else line = t; } return [...out, line]; };

/** A two-page scouting report built from the same numbers as the player's page. */
export async function scoutingReport(doc: PlayerDoc, team: Team, teams: Record<number, Team>, season: number, through: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create(), p = doc.card;
  const R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold), I = await pdf.embedFont(StandardFonts.HelveticaBoldOblique);
  pdf.setTitle(latin(`${p.name} scouting report`)); pdf.setAuthor("Halfcourt");
  const W = 612, M = 48, ink = rgb(0.07, 0.08, 0.17), dim = rgb(0.38, 0.4, 0.52), pale = rgb(0.91, 0.92, 0.96);
  const main = hex(/^#[0-9a-f]{6}$/i.test(team.color) ? team.color : "#1a1f42");
  let g = pdf.addPage([W, 792]);
  const text = (s: string, x: number, y: number, size = 11, f = R, color = ink) => g.drawText(latin(s), { x, y, size, font: f, color });
  const right = (s: string, x: number, y: number, size = 11, f = R, color = ink) => text(s, x - f.widthOfTextAtSize(latin(s), size), y, size, f, color);
  const bar = (x: number, y: number, w: number, v: number, color = main) => { g.drawRectangle({ x, y, width: w, height: 7, color: pale }); if (v > 0) g.drawRectangle({ x, y, width: (w * Math.min(100, v)) / 100, height: 7, color }); };
  const foot = (n: number) => { text(`Halfcourt scouting report, ${seasonLabel(season)}, games through ${day(through)}. Written automatically from statistics.`, M, 30, 8.5, R, dim); right(`${n} of 2`, W - M, 30, 8.5, R, dim); };

  g.drawRectangle({ x: 0, y: 792 - 150, width: W, height: 150, color: ink });
  g.drawRectangle({ x: 0, y: 792 - 156, width: W, height: 6, color: main });
  const white = rgb(1, 1, 1), soft = rgb(0.78, 0.8, 0.9);
  text(p.name, M, 718, p.name.length > 20 ? 25 : 32, B, white);
  text([team.fullName, p.pos, p.height, p.age !== null && `age ${p.age}`, p.exp === 0 ? "rookie" : p.exp !== null && `${p.exp} years of experience`].filter(Boolean).join(", "), M, 694, 11.5, R, soft);
  right(String(p.score), W - M, 708, 46, I, white); right(p.star ? "Gem Score (not ranked, already a star)" : `Gem Score, ranked ${ordinal(p.rank!)}`, W - M, 690, 10, R, soft);
  ([["Points", p.ppg], ["Rebounds", p.rpg], ["Assists", p.apg], ["Minutes", p.mpg], ["True shooting", `${p.ts}%`], ["Impact", signed(p.impact)]] as const).forEach(([k, v], i) => { text(typeof v === "number" ? v.toFixed(1) : v, M + i * 86, 664, 16, B, white); text(k, M + i * 86, 651, 8.5, R, soft); });

  let y = 606;
  const head = (s: string) => { text(s, M, y, 15, B); y -= 20; };
  head(p.star ? "What the numbers say" : "Why he stands out");
  for (const s of [...doc.explain, ...(doc.caution ? [doc.caution] : [])]) { for (const l of wrap(s, R, 11, W - 2 * M)) { text(l, M, y); y -= 15; } y -= 5; }
  y -= 12; head("Score breakdown");
  for (const x of PARTS) { const v = p.parts[x.key]; text(x.label, M, y, 11, B); bar(M + 90, y, 200, v ?? 50, v === null ? dim : main); text(v === null ? "not measured, counts as 50" : String(Math.round(v)), M + 300, y, 11, R, v === null ? dim : ink); y -= 18; }
  y -= 14; head(`Last ${doc.recent.games} games against the games before`);
  for (const [k, a, b, u] of [["Points", doc.earlier.pts, doc.recent.pts, ""], ["Rebounds", doc.earlier.reb, doc.recent.reb, ""], ["Assists", doc.earlier.ast, doc.recent.ast, ""], ["True shooting", doc.earlier.ts, doc.recent.ts, "%"]] as const) {
    const f = (n: number | null) => (n === null ? "-" : `${n.toFixed(1)}${u}`);
    text(k, M, y, 11, B); right(f(a), M + 160, y); right(f(b), M + 230, y, 11, B); if (a !== null && b !== null) right(signed(b - a), M + 290, y, 11, R, dim); y -= 16;
  }
  foot(1);

  g = pdf.addPage([W, 792]); y = 736;
  head("Against the league"); text("Percentile among this season's regulars. Counting stats are per 36 minutes.", M, y + 4, 9.5, R, dim); y -= 16;
  for (const s of doc.stats) { text(s.label, M, y, 11, B); bar(M + 130, y, 230, s.pct ?? 0); right(s.value === null ? "-" : s.key === "io" || s.key === "id" ? signed(s.value) : `${s.value.toFixed(1)}${["ts", "fg3", "usage"].includes(s.key) ? "%" : ""}`, M + 420, y, 11, B); if (s.pct !== null) right(ordinal(Math.min(99, Math.max(1, Math.round(s.pct)))), M + 470, y, 11, R, dim); y -= 18; }
  y -= 16; head("Recent games");
  const cols: [string, number][] = [["MIN", 190], ["PTS", 235], ["REB", 280], ["AST", 325], ["STL", 370], ["BLK", 415], ["Game Score", 500]];
  text("Game", M, y, 9.5, B, dim); for (const [c, x] of cols) right(c, M + x, y, 9.5, B, dim); y -= 16;
  for (const q of doc.games.slice(-10).reverse()) { text(`${day(q.d)} ${q.h ? "vs" : "at"} ${q.o ? teams[q.o]?.abbr ?? "" : ""}, ${q.w ? "won" : "lost"}`, M, y, 10); [q.min, q.pts, q.reb, q.ast, q.stl, q.blk].forEach((v, i) => right(String(Math.round(v)), M + cols[i][1], y, 10)); right(q.gs.toFixed(1), M + 500, y, 10, B); y -= 15; }
  y -= 18; head("How to read this");
  for (const l of wrap("Impact is an estimate of the points per 100 possessions he is worth to his team, fitted on real five-man lineups. The Gem Score weighs impact, how overlooked he is, recent form, growth and shooting efficiency, and pulls small samples toward 50. Short stretches of games swing a lot, so treat recent changes as hints.", R, 10, W - 2 * M)) { text(l, M, y, 10, R, dim); y -= 13; }
  foot(2);
  return pdf.save();
}
