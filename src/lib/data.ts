import "server-only";
import { cache } from "react";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { GamesDoc, MatchupDoc, MetaDoc, ModelDoc, TeamDoc, TeamsDoc, Team, TrackerDoc } from "./types";
import type { GemsDoc, PlayerDoc } from "./gems";
import type { PastPlayer } from "./history";
import type { TradeDoc } from "./trade/types";
import type { PoolDoc, SimDoc, TeamYear } from "./sim/types";

/** How long a page may reuse data before asking the database again. */
const REVALIDATE_SECONDS = 300;

/** Pages read the bundled files unless SITE_DATA=supabase. Accounts and games use Supabase whenever its keys are set. */
export const usingDatabase = () => process.env.SITE_DATA === "supabase" && Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY);

async function fromDatabase(key: string): Promise<unknown> {
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY!;
  const url = new URL("/rest/v1/documents", process.env.SUPABASE_URL);
  url.searchParams.set("key", `eq.${key}`);
  url.searchParams.set("select", "payload");
  const headers: Record<string, string> = { apikey };
  if (!apikey.startsWith("sb_")) headers.Authorization = `Bearer ${apikey}`; // legacy anon keys
  const res = await fetch(url, { headers, next: { revalidate: REVALIDATE_SECONDS }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Database returned ${res.status} for "${key}"`);
  const rows = (await res.json()) as { payload: unknown }[];
  return rows[0]?.payload ?? null;
}

async function fromSnapshot(key: string): Promise<unknown> {
  const file = path.join(process.cwd(), "data", "snapshot", ...key.split(":")) + ".json";
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** Returns null when a document does not exist; throws when the source is unreachable. */
const read = cache(async (key: string) => {
  if (!/^[a-z]+(:[a-z0-9]+)?$/.test(key)) return null; // keys can come from the URL
  return usingDatabase() ? fromDatabase(key) : fromSnapshot(key);
});

async function required<T>(key: string): Promise<T> {
  const doc = await read(key);
  if (!doc) throw new Error(`"${key}" has not been published yet. Run: python -m pipeline update`);
  return doc as T;
}

export const getGames = () => required<GamesDoc>("games");
export const getTeams = () => required<TeamsDoc>("teams");
export const getTracker = () => required<TrackerDoc>("tracker");
export const getModel = () => required<ModelDoc>("model");
export const getMeta = () => required<MetaDoc>("meta");
export const getMatchup = async (id: string) => (await read(`matchup:${id}`)) as MatchupDoc | null;
export const getTeam = async (slug: string) => (await read(`team:${slug}`)) as TeamDoc | null;

/** Newer sections. Null until the first update that publishes them. */
export const getGems = async () => (await read("gems")) as GemsDoc | null;
export const getPlayer = async (id: string) => (await read(`player:${id}`)) as PlayerDoc | null;
export const getSim = async () => (await read("sim")) as SimDoc | null;
export const getPool = async () => (await read("pool")) as PoolDoc | null;
export const getTrade = async () => (await read("trade")) as TradeDoc | null;
export const getTeamYear = async () => (await read("teamyear")) as { teams: TeamYear[] } | null;

/** Finished seasons, 1996-97 on. These never change, so they ship with the site instead of living in the database. */
const past = cache(async (name: string): Promise<unknown> => JSON.parse(await readFile(path.join(process.cwd(), "data", "history", `${name}.json`), "utf8")));
export const getPastTeams = async () => ((await past("teams")) as TeamYear[]).filter((t) => t.fin !== null);
export async function getPastPlayers(year: number): Promise<PastPlayer[]> {
  const { cols, rows } = (await past(`players-${year}`)) as { cols: string[]; rows: unknown[][] };
  return rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])) as unknown as PastPlayer);
}

export type TeamMap = Record<number, Team>;
export async function getTeamMap(): Promise<TeamMap> {
  return Object.fromEntries((await getTeams()).teams.map((t) => [t.id, t]));
}
