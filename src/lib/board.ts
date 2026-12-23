import "server-only";
import { createSource } from "./live-source";
/** One copy of each day's scoreboard for every route that needs it. */
export const readBoard = createSource();
/** Only nearby dates, so the endpoints cannot be used to flood the upstream with cache misses. */
export const nearby = (date: string) => { const ms = Date.parse(`${date}T12:00:00Z`); return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(ms) && Math.abs(ms - Date.now()) <= 9 * 86_400_000; };
