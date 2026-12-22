import { getGems, getPlayer, getTeams } from "@/lib/data";
import { currentUser, handle, HttpError, isPro, proOpen, rpc } from "@/lib/play/server";
import { latin, scoutingReport } from "@/lib/report";
export const dynamic = "force-dynamic";
/** A scouting report as a PDF. Members have a daily allowance, counted in the database. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  let file: { bytes: Uint8Array; name: string } | null = null;
  const r = await handle(async () => {
    const { id } = await params, [doc, gems, { teams }, user] = await Promise.all([/^\d{1,9}$/.test(id) ? getPlayer(id) : null, getGems(), getTeams(), currentUser()]);
    if (!doc || !gems) throw new HttpError(404, "No such player.");
    if (!isPro(user)) throw new HttpError(402, "Scouting reports to download are part of Pro.");
    if (user && !proOpen() && !(await rpc<boolean>("use_quota", { p_user: user.id, p_feature: "reports" }))) throw new HttpError(429, "You have reached today's limit for reports. It resets at midnight Eastern.");
    const by = Object.fromEntries(teams.map((t) => [t.id, t]));
    file = { bytes: await scoutingReport(doc, by[doc.card.team], by, gems.season, gems.through), name: latin(doc.card.name).replace(/[^A-Za-z0-9]+/g, "-") };
    return null;
  });
  if (!r.ok || !file) return r;
  const { bytes, name } = file as { bytes: Uint8Array; name: string };
  return new Response(bytes as BodyInit, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}-scouting-report.pdf"`, "Cache-Control": "private, no-store" } });
}
