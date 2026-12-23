export const MODES = ["trivia", "mystery", "grid", "duel", "career", "five"] as const;
export type DailyMode = (typeof MODES)[number];
export type Mode = DailyMode | "survival";
export type Level = "easy" | "medium" | "hard";

export interface Question { id: string; cat: string; q: string; options: string[]; answer: number; note: string; level: Level; teams: number[] }
export interface BankPlayer {
  id: number; n: string; a: number; b: number; teams: number[]; has: string[]; pos: string; in: number | null; gp: number; whole: boolean; avg: [number, number, number];
  seasons: number; rings: number; best: [number, number, number, number] | null; pick: [number, number] | null; school: string | null; fame: number; path: [number, string, number, number, number][];
}
export interface DuelStat { key: string; label: string; dec: number; scope: string; rows: [number, number, number | null][] }
export interface FiveRow { id: string; y: number; team: number; teamName: string; title: string; detail: string; level: Level; players: { id: number; pos: string; ppg: number | null }[] }
export interface Bank { through: number; criteria: { key: string; label: string }[]; trivia: Question[]; players: BankPlayer[]; duels: DuelStat[]; fives: FiveRow[]; teams: Record<number, string> }

export interface Options { cat?: string; level?: Level; team?: number; /** A history collection. Trivia only. */ set?: string }

/** What a round contains, answers included. Never leaves the server. */
export type Axis = { team: number } | { key: string; label: string };
export interface DuelPair { label: string; scope: string; dec: number; a: [number, number, number | null]; b: [number, number, number | null] }
export type Content =
  | { mode: "trivia"; questions: Question[] }
  | { mode: "survival"; questions: Question[] }
  | { mode: "mystery"; player: number }
  | { mode: "grid"; rows: Axis[]; cols: Axis[] }
  | { mode: "duel"; pairs: DuelPair[] }
  | { mode: "career"; players: number[] }
  | { mode: "five"; five: FiveRow };

/** Only what the player did. Everything shown on screen is worked out from this and the content. */
export type Action = number | { cell: number; id: number };
export interface State { moves: Action[] }

export interface Name { id: number; name: string }
export interface View {
  mode: Mode; done: boolean; score: number; max: number; summary: string; marks: ("hit" | "miss" | "part")[];
  trivia?: { index: number; total: number; question: { q: string; options: string[]; cat: string; level: Level } | null; past: { q: string; options: string[]; picked: number; answer: number; note: string }[] };
  mystery?: { clues: { label: string; value: string; teams?: number[] }[]; guesses: (Name & { pos: Hint; height: Hint; debut: Hint; shared: number[]; right: boolean })[]; left: number; answer: Name | null };
  grid?: { rows: Axis[]; cols: Axis[]; cells: (Name | null)[]; misses: { cell: number; name: string }[]; left: number; answers: { count: number; names: string[] }[] | null };
  duel?: { index: number; streak: number; pair: DuelView | null; past: (DuelView & { picked: 0 | 1; right: boolean })[]; total: number };
  career?: { index: number; total: number; path: [number, string, number, number, number][] | null; hints: { label: string; value: string }[]; tries: Name[]; past: (Name & { tries: number; right: boolean; path: [number, string, number, number, number][] })[] };
  five?: { title: string; detail: string; team: number; teamName: string; y: number; spots: { pos: string; ppg: number | null; player: Name | null; found: boolean }[]; wrong: Name[]; strikes: number };
}
export type Hint = { value: string; match: "yes" | "near" | "no"; dir?: "up" | "down" };
export interface DuelView { label: string; scope: string; dec: number; a: { id: number; name: string; year: number | null; value: number }; b: { id: number; name: string; year: number | null; value: number | null } }
