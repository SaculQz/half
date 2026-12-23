const ET = "America/New_York";
const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: ET, ...o });
const timeF = f({ hour: "numeric", minute: "2-digit" });
const clockF = f({ hour: "numeric", minute: "2-digit", second: "2-digit" });
const dayF = f({ weekday: "short", month: "short", day: "numeric" });
const longF = f({ weekday: "long", month: "long", day: "numeric" });
const isoF = new Intl.DateTimeFormat("en-CA", { timeZone: ET, year: "numeric", month: "2-digit", day: "2-digit" });

/** Calendar dates carry no time; noon UTC lands on the same day in Eastern time. */
const asDate = (s: string) => new Date(s.length === 10 ? `${s}T12:00:00Z` : s);

export const dayParts = (s: string) => {
  const d = asDate(s);
  return { weekday: f({ weekday: "short" }).format(d), month: f({ month: "short" }).format(d), num: f({ day: "numeric" }).format(d) };
};
export const time = (iso: string) => `${timeF.format(new Date(iso))} ET`;
export const clockTime = (iso: string) => `${clockF.format(new Date(iso))} ET`;
/** The basketball day. Late games run past midnight, so a day lasts until 3 a.m. Eastern. */
export const gameDay = (now: number) => etDate(new Date(now - 3 * 3_600_000));
export const day = (s: string) => dayF.format(asDate(s));
export const longDay = (s: string) => longF.format(asDate(s));
export const stamp = (iso: string) => `${dayF.format(new Date(iso))}, ${time(iso)}`;
export const etDate = (d: Date) => isoF.format(d);
export const pct = (x: number | null | undefined, digits = 0) => (x == null ? "–" : `${(100 * x).toFixed(digits)}%`);
/** Both sides of a matchup as whole percentages that always add up to 100. */
export const split = (homeProb: number) => {
  const home = Math.round(homeProb * 100);
  return { home: `${home}%`, away: `${100 - home}%` };
};
/** How sure a forecast is, in the same bands the backtest reports. */
export const confidence = (p: number) => {
  const fav = Math.round(100 * Math.max(p, 1 - p)) / 100; // judge the number people see
  return fav >= 0.75 ? "Strong favorite" : fav >= 0.65 ? "Likely winner" : fav >= 0.55 ? "Slight edge" : "Toss-up";
};
export const signed = (x: number | null | undefined, digits = 1) =>
  x == null ? "–" : `${Number(x.toFixed(digits)) > 0 ? "+" : Number(x.toFixed(digits)) < 0 ? "−" : ""}${Math.abs(x).toFixed(digits)}`;
export const seasonLabel = (end: number) => `${end - 1}–${String(end).slice(2)}`;
export const ordinal = (n: number) => {
  const r = n % 100;
  return `${n}${r > 10 && r < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};

/** Injury reports carry Eastern wall-clock time with no offset. */
export const wallClock = (s: string) => {
  const d = new Date(`${s}:00Z`);
  const o = { timeZone: "UTC" } as const;
  return `${new Intl.DateTimeFormat("en-US", { ...o, month: "short", day: "numeric" }).format(d)}, ${new Intl.DateTimeFormat("en-US", { ...o, hour: "numeric", minute: "2-digit" }).format(d)} ET`;
};
