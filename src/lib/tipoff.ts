/** Tip-off times in the visitor's own time zone. Without a zone (while the page is still loading) they are Eastern, and say so. */
export interface Tip { /** "7:30 PM", or null when the league has not set a time. */ time: string | null; zone: string; /** "Wed, Dec 23", only when the game falls on another date for this visitor. */ day: string | null }
const ET = "America/New_York";
const fmt = (o: Intl.DateTimeFormatOptions, zone: string) => new Intl.DateTimeFormat("en-US", { ...o, timeZone: zone });
const ymd = (d: Date, zone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** The schedule marks an undecided time as midnight Eastern. No NBA game starts then. */
export const undecided = (iso: string) => fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, ET).format(new Date(iso)) === "00:00";
/** `date` is the league's date for the game, which is the day the visitor picked. */
export function tipoff(iso: string, zone?: string, date?: string): Tip {
  const d = new Date(iso), z = zone || ET, name = fmt({ timeZoneName: "short" }, z).formatToParts(d).find((p) => p.type === "timeZoneName")?.value ?? "";
  if (Number.isNaN(d.getTime()) || undecided(iso)) return { time: null, zone: "", day: null };
  return { time: fmt({ hour: "numeric", minute: "2-digit", hour12: true }, z).format(d).replace(/[\u202f\u00a0]/g, " "), zone: zone ? name : "ET", day: date && ymd(d, z) !== date ? fmt({ weekday: "short", month: "short", day: "numeric" }, z).format(d) : null };
}
