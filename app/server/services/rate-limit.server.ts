import { sha256 } from "../crypto.server";
import type { App } from "../context.server";

interface Limit {
  name: string;
  /** Who is being limited: an address, a phone number, an email. Stored only as a hash. */
  key: string;
  max: number;
  windowSeconds: number;
}

/** Counts one attempt and says whether it is still within the limit. */
export async function withinLimit(app: App, limit: Limit): Promise<boolean> {
  const windowMs = limit.windowSeconds * 1000;
  const windowNo = Math.floor(app.now / windowMs);
  const bucket = `${limit.name}:${(await sha256(limit.key)).slice(0, 32)}`;
  const row = await app.db.first<{ hits: number }>(
    `INSERT INTO rate_limits (bucket, window_no, hits, expires_at) VALUES (?, ?, 1, ?)
     ON CONFLICT (bucket, window_no) DO UPDATE SET hits = hits + 1 RETURNING hits`,
    bucket, windowNo, (windowNo + 1) * windowMs,
  );
  return (row?.hits ?? 1) <= limit.max;
}

export async function clearLimit(app: App, name: string, key: string): Promise<void> {
  await app.db.run("DELETE FROM rate_limits WHERE bucket = ?", `${name}:${(await sha256(key)).slice(0, 32)}`);
}
