import { readImageInfo } from "~/core/image-header";
import { MEDIA_FILE, type MediaRef } from "~/core/media";
import type { AdminUser, App } from "../context.server";
import { fromBase64, randomString, toBase64 } from "../crypto.server";
import { mediaJson, parseMedia } from "../media-ref.server";
import { audit, auditStatement } from "./audit.server";

/**
 * Pictures are resized in the owner's browser, which also strips the camera's hidden data such as GPS
 * position. The server then checks every file by its real bytes before storing it.
 *
 * With an R2 bucket connected the files go there. Without one they go into the database, so the shop
 * works before R2 is switched on. Each picture remembers where it lives, so both can exist together.
 */
export const MAX_FILES = 4;
const MAX_BYTES_R2 = 4_000_000;
/** D1 rows are limited to 2 MB and base64 adds a third. */
const MAX_BYTES_D1 = 1_300_000;
const MAX_SIDE = 4096;
const MIME: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", png: "image/png" };

export type UploadResult = { ok: true; image: MediaRef } | { ok: false; message: string };

export async function saveUpload(app: App, actor: AdminUser, files: File[], alt: string): Promise<UploadResult> {
  if (!files.length || files.length > MAX_FILES) return { ok: false, message: "ছবি পাওয়া যায়নি। আবার চেষ্টা করুন" };
  const storage = app.env.MEDIA ? "r2" : "d1";
  const limit = storage === "r2" ? MAX_BYTES_R2 : MAX_BYTES_D1;
  const renditions = new Map<number, { bytes: Uint8Array<ArrayBuffer>; height: number }>();
  let ext: string | null = null;

  for (const file of files) {
    if (file.size > limit) return { ok: false, message: "ছবিটি খুব বড়। ছোট ছবি দিন" };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = readImageInfo(bytes);
    if (!info) return { ok: false, message: "শুধু JPG, PNG বা WebP ছবি দেওয়া যাবে" };
    if (Math.max(info.width, info.height) > MAX_SIDE) return { ok: false, message: "ছবির মাপ খুব বড়। সর্বোচ্চ ৪০৯৬ পিক্সেল" };
    if (ext && ext !== info.ext) return { ok: false, message: "ছবির ফাইলগুলো একই ধরনের নয়" };
    ext = info.ext;
    renditions.set(info.width, { bytes, height: info.height });
  }

  const id = `${storage === "r2" ? "r" : "d"}${randomString(15, "abcdefghijklmnopqrstuvwxyz0123456789")}`;
  const widths = [...renditions.keys()].sort((a, b) => a - b);
  const largest = widths[widths.length - 1]!;
  const { height } = renditions.get(largest)!;
  const total = [...renditions.values()].reduce((sum, item) => sum + item.bytes.length, 0);
  const row = app.db.insertStmt("media", {
    id, storage, ext: ext!, widths: JSON.stringify(widths), width: largest, height, bytes: total, alt, created_at: app.now, created_by: actor.id,
  });

  if (storage === "r2") {
    await Promise.all(widths.map((width) => app.env.MEDIA!.put(`media/${id}-${width}.${ext}`, renditions.get(width)!.bytes, { httpMetadata: { contentType: MIME[ext!]! } })));
    await row.run();
  } else {
    await app.db.batch([
      row,
      ...widths.map((width) => app.db.stmt("INSERT INTO media_blobs (key, media_id, mime, data_base64) VALUES (?, ?, ?, ?)", `${id}-${width}.${ext}`, id, MIME[ext!]!, toBase64(renditions.get(width)!.bytes))),
    ]);
  }
  await audit(app, actor, { action: "media.uploaded", entityType: "media", entityId: id });
  return { ok: true, image: { id, ext: ext!, widths, w: largest, h: height, alt } };
}

/** Files never change once stored, so browsers may keep them for a year. The edge lets go after an hour, so a deleted picture is soon gone. */
export async function serveMedia(app: App, file: string): Promise<Response> {
  const match = MEDIA_FILE.exec(file);
  if (!match) return new Response("Not found", { status: 404 });
  let body: BodyInit | null = null;
  if (match[1]!.startsWith("r")) {
    const object = await app.env.MEDIA?.get(`media/${file}`);
    body = object ? (object.body as unknown as ReadableStream) : null;
  } else {
    const blob = await app.db.first<{ data_base64: string }>("SELECT data_base64 FROM media_blobs WHERE key = ?", file);
    body = blob ? fromBase64(blob.data_base64) : null;
  }
  if (!body) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(body, {
    headers: {
      "Content-Type": MIME[match[3]!]!,
      "Cache-Control": "public, max-age=31536000, s-maxage=3600, immutable",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export interface MediaRow {
  id: string;
  image: MediaRef;
  bytes: number;
  storage: "r2" | "d1";
  created_at: number;
  used: number;
}

const USED = `(SELECT COUNT(*) FROM product_images WHERE media_id = m.id) + (SELECT COUNT(*) FROM articles WHERE media_id = m.id OR body_bn LIKE '%' || m.id || '%' OR body_en LIKE '%' || m.id || '%')
  + (SELECT COUNT(*) FROM banners WHERE media_id = m.id) + (SELECT COUNT(*) FROM categories WHERE media_id = m.id) + (SELECT COUNT(*) FROM species WHERE media_id = m.id)
  + (SELECT COUNT(*) FROM settings WHERE value LIKE '%' || m.id || '%') + (SELECT COUNT(*) FROM pages WHERE body_bn LIKE '%' || m.id || '%' OR body_en LIKE '%' || m.id || '%')
  + (SELECT COUNT(*) FROM products WHERE description_bn LIKE '%' || m.id || '%' OR description_en LIKE '%' || m.id || '%')`;

export async function listMedia(app: App, page: number, pageSize: number): Promise<{ rows: MediaRow[]; total: number; bytes: number }> {
  const [rows, totals] = await app.db.readAll<[Array<Omit<MediaRow, "image"> & { image: string }>, Array<{ n: number; bytes: number | null }>]>([
    app.db.stmt(`SELECT m.id, ${mediaJson("m")} AS image, m.bytes, m.storage, m.created_at, ${USED} AS used FROM media m ORDER BY m.created_at DESC, m.id LIMIT ? OFFSET ?`, pageSize, (page - 1) * pageSize),
    app.db.stmt("SELECT COUNT(*) AS n, SUM(bytes) AS bytes FROM media"),
  ]);
  return { rows: rows.map((row) => ({ ...row, image: parseMedia(row.image)! })), total: totals[0]?.n ?? 0, bytes: totals[0]?.bytes ?? 0 };
}

/** Only pictures that nothing uses can be deleted. */
export async function deleteMedia(app: App, actor: AdminUser, id: string): Promise<boolean> {
  const row = await app.db.first<{ image: string; storage: string; used: number }>(`SELECT ${mediaJson("m")} AS image, m.storage, ${USED} AS used FROM media m WHERE m.id = ?`, id);
  const image = parseMedia(row?.image);
  if (!row || !image || row.used > 0) return false;
  await app.db.batch([app.db.stmt("DELETE FROM media WHERE id = ?", id), auditStatement(app, actor, { action: "media.deleted", entityType: "media", entityId: id })]);
  if (row.storage === "r2") await app.env.MEDIA?.delete(image.widths.map((width) => `media/${image.id}-${width}.${image.ext}`));
  return true;
}
