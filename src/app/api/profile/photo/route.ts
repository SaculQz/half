import sharp from "sharp";
import { handle, HttpError, limit, mustUser, rpc } from "@/lib/play/server";
export const dynamic = "force-dynamic";
const MAX = 3_000_000;
const own = (req: Request) => { const o = req.headers.get("origin"); if (!o || new URL(o).host !== (req.headers.get("x-forwarded-host") ?? req.headers.get("host"))) throw new HttpError(403, "Requests from other sites are not accepted."); };
/**
 * A profile picture. The file is judged by its contents, not its name, then drawn again from scratch at 320 pixels.
 * Drawing it again drops everything but the picture: location, camera, dates and anything hidden after the image.
 */
export const POST = (req: Request) => handle(async () => {
  own(req);
  const user = await mustUser();
  await limit("photo", user.id, 15, 3600, "That is a lot of pictures. Try again in an hour.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX) throw new HttpError(413, "Use a picture under 3 MB.");
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length > MAX) throw new HttpError(413, "Use a picture under 3 MB.");
  let out: Buffer;
  try {
    const img = sharp(raw, { limitInputPixels: 40_000_000, failOn: "error" }), m = await img.metadata();
    if (!["jpeg", "png", "webp"].includes(m.format ?? "") || (m.pages ?? 1) > 1) throw new Error("format");
    if ((m.width ?? 0) < 64 || (m.height ?? 0) < 64) throw new HttpError(400, "That picture is too small. Use one at least 64 pixels wide.");
    out = await img.rotate().resize(320, 320, { fit: "cover" }).flatten({ background: "#11142c" }).webp({ quality: 82 }).toBuffer();
  } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(400, "Use a JPEG, PNG or WebP picture."); }
  return { photo: await rpc<string>("avatar_set", { p_user: user.id, p_image: out.toString("base64") }) };
});
export const DELETE = (req: Request) => handle(async () => { own(req); await rpc("avatar_remove", { p_user: (await mustUser()).id }); return { ok: true }; });
