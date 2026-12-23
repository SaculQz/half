/** What a profile may contain. The same checks run in the form, for quick answers, and on the server, which decides. */

export const NAME = /^[A-Za-z0-9_]{3,16}$/;
const RUDE = /fuck|shit|cunt|nigg|fag|rape|nazi|hitler|porn|bitch|whore|slut/i;
const TAKEN = /admin|moderator|halfcourt|support|official/i;
/** Says what is wrong with a username, or null when it is fine. Whether somebody has it is a separate question. */
export function nameProblem(n: string): string | null {
  if (n.length < 3) return "Use at least 3 characters.";
  if (n.length > 16) return "Use 16 characters or fewer.";
  if (!NAME.test(n)) return "Use only letters, numbers and underscores.";
  if (RUDE.test(n) || TAKEN.test(n)) return "That username is not allowed. Pick another.";
  return null;
}
/** Tidies text people type: no control or invisible characters, no angle brackets, single spaces. */
export const clean = (x: unknown, max: number) => (typeof x === "string" ? [...x.normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}<>]/gu, "").replace(/\s+/g, " ").trim()].slice(0, max).join("").trim() : "");
export const shownProblem = (n: string) => (!n ? "Enter a name." : RUDE.test(n.replace(/[^a-z]/gi, "")) || TAKEN.test(n) ? "That name is not allowed. Pick another." : null);
export const emailOk = (e: string) => e.length <= 200 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/.test(e);

/** Other usernames close to the one somebody wanted. `n` makes the numbers differ between tries. */
export function similar(want: string, n: number): string[] {
  const base = (want.replace(/[^A-Za-z0-9_]/g, "").replace(/_+$/, "") || "fan").slice(0, 11), num = 10 + (Math.abs(n) % 90);
  return [...new Set([`${base}_${num}`, `${base}${num + 7}`, `${base}_fan`, `${base}_hoops`.slice(0, 16), `the_${base}`, `${base}${num * 11}`, `${base}_nba`])].filter((x) => !nameProblem(x));
}

const COMMON = /^(password|passw0rd|qwerty|letmein|welcome|iloveyou|basketball|abc123|123456|111111|monkey|dragon|football|sunshine|princess)/i;
/** 0 to 4. Length counts most; variety helps; common starts, repeats and your own name or email hold it down. */
export function strength(p: string, about: string[] = []): { score: 0 | 1 | 2 | 3 | 4; label: string; hint: string | null } {
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  const own = about.some((a) => a.length >= 3 && p.toLowerCase().includes(a.toLowerCase()));
  if (p.length < 8) return { score: 0, label: "Too short", hint: "Use at least 8 characters." };
  if (COMMON.test(p) || new Set(p).size < 5 || own) return { score: 1, label: "Weak", hint: own ? "Leave your name and email out of it." : "This is easy to guess. Try a few unrelated words." };
  const s = (p.length >= 16 ? 3 : p.length >= 12 ? 2 : 1) + (kinds >= 3 ? 1 : 0);
  const score = Math.min(4, Math.max(1, s)) as 1 | 2 | 3 | 4;
  return { score, label: ["", "Weak", "Fair", "Good", "Strong"][score], hint: score < 3 ? "Longer is stronger. Try 12 characters or more." : null };
}
export const passwordProblem = (p: string) => (p.length < 8 ? "Use a password of at least 8 characters." : p.length > 72 ? "Use a password of 72 characters or fewer." : COMMON.test(p) || new Set(p).size < 5 ? "That password is too easy to guess. Pick another." : null);

/** Drawn avatars and banners. Those marked Pro are checked on the server when somebody picks one. */
export interface Look { key: string; name: string; pro?: true }
export const AVATARS: Look[] = [
  { key: "ball", name: "Game ball" }, { key: "hoop", name: "Hoop" }, { key: "bolt", name: "Fast break" }, { key: "flame", name: "Heat check" }, { key: "whistle", name: "Whistle" }, { key: "clock", name: "Shot clock" }, { key: "sneaker", name: "High top" }, { key: "jersey", name: "Jersey" },
  { key: "crown", name: "Crown", pro: true }, { key: "trophy", name: "Trophy", pro: true }, { key: "comet", name: "Comet ball", pro: true }, { key: "diamond", name: "Hidden gem", pro: true },
];
export const BANNERS: Look[] = [
  { key: "team", name: "Team colors" }, { key: "night", name: "Night game" }, { key: "sunset", name: "Sunset run" }, { key: "hardwood", name: "Hardwood" },
  { key: "gold", name: "Gold standard", pro: true }, { key: "aurora", name: "Aurora", pro: true }, { key: "blueprint", name: "Playbook", pro: true },
];
export const lookOf = (list: Look[], key: unknown) => list.find((x) => x.key === key);

export const SHOW = { team: "Favorite team", since: "Member since date", stats: "Streaks and trivia stats", badges: "Achievements", scores: "High scores", ranks: "Leaderboard ranks", favorites: "Teams I follow" } as const;
export type Show = Record<keyof typeof SHOW, boolean>;
export const PREFS = { streak: "Streak reminder", badges: "New badge alerts", friends: "Friend request alerts", news: "Product news by email" } as const;
export type Prefs = Record<keyof typeof PREFS, boolean>;
/** Keeps only known switches with true or false in them. */
export const switches = <K extends string>(x: unknown, known: Record<K, string>): Partial<Record<K, boolean>> => Object.fromEntries(Object.entries(typeof x === "object" && x ? x : {}).filter(([k, v]) => Object.hasOwn(known, k) && typeof v === "boolean")) as Partial<Record<K, boolean>>;

/** Where to go after signing in: a page on this site, or the home page. */
export const inside = (p: unknown) => (typeof p === "string" && /^\/(?![/\\])[\w\-./?=&%,~+]{0,300}$/.test(p) && !p.startsWith("/api") ? p : "/");
export const withParam = (p: string, k: string, v: string) => { const u = new URL(p, "http://x"); u.searchParams.set(k, v); return u.pathname + u.search; };
