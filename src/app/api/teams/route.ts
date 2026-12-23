import { getTeams } from "@/lib/data";
export const revalidate = 86400;
/** The 30 teams with their colors and logos, for the pages that load them only when needed. */
export async function GET() {
  const { teams } = await getTeams();
  return Response.json(teams.map(({ id, abbr, slug, city, name, fullName, color, altColor, logo }) => ({ id, abbr, slug, city, name, fullName, color, altColor, logo })));
}
