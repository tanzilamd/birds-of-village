import { DAY_MS, dhakaDayNumber, dhakaDayStart } from "~/core/dates";
import { formatNumber, formatTaka } from "~/core/digits";
import type { AdminUser, App } from "../context.server";
import { audit } from "./audit.server";
import { deliverPending, notify } from "./notifications.server";
import { getSettings } from "./settings.server";
import { syncYouTube } from "./youtube.server";

const HOUR_MS = 3_600_000;
const SUMMARY_HOUR = 21;

const readMeta = async (app: App, key: string) => (await app.db.first<{ value: string }>("SELECT value FROM meta WHERE key = ?", key))?.value ?? null;
const writeMeta = (app: App, key: string, value: string) =>
  app.db.run("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, value);

/** Runs once an hour from the Cron Trigger. Every step stands alone, so one failure never stops the rest. */
export async function runHourly(app: App): Promise<Record<string, unknown>> {
  const report: Record<string, unknown> = {};
  const step = async (name: string, work: () => Promise<unknown>) => {
    try {
      report[name] = await work();
    } catch (error) {
      report[name] = "failed";
      console.error(`Hourly job "${name}" failed:`, error instanceof Error ? error.message : "unknown");
    }
  };
  await step("cleanup", () => cleanUp(app));
  await step("youtube", () => autoSync(app));
  await step("summary", () => dailySummary(app));
  await step("notifications", () => deliverPending(app));
  return report;
}

export async function cleanUp(app: App): Promise<number> {
  const { db, now } = app;
  const results = await db.batch([
    db.stmt("DELETE FROM rate_limits WHERE expires_at < ?", now),
    db.stmt("DELETE FROM admin_sessions WHERE expires_at < ?", now),
    db.stmt("DELETE FROM order_access WHERE expires_at < ?", now),
    db.stmt("DELETE FROM notifications WHERE created_at < ?", now - 90 * DAY_MS),
    db.stmt("DELETE FROM audit_logs WHERE created_at < ?", now - 730 * DAY_MS),
  ]);
  return results.reduce((sum, result) => sum + result.meta.changes, 0);
}

async function autoSync(app: App) {
  const { youtube } = await getSettings(app.db);
  if (!youtube.autoSync || !app.env.YOUTUBE_API_KEY) return "off";
  const last = JSON.parse((await readMeta(app, "youtube_sync")) ?? "{}") as { at?: number };
  return last.at && app.now - last.at < 6 * HOUR_MS - 60_000 ? "not due" : syncYouTube(app);
}

/** One short message at 9 pm with the day's numbers, if the owner switched it on. */
async function dailySummary(app: App) {
  const { notifications } = await getSettings(app.db);
  if (!notifications.dailySummary) return "off";
  const today = dhakaDayNumber(app.now);
  const hour = Math.floor((app.now - dhakaDayStart(app.now)) / HOUR_MS);
  if (hour < SUMMARY_HOUR || (await readMeta(app, "summary_day")) === String(today)) return "not due";
  const from = dhakaDayStart(app.now);
  const row = await app.db.first<{ placed: number; value: number; delivered: number; sales: number; waiting: number; low: number }>(
    `SELECT (SELECT COUNT(*) FROM orders WHERE created_at >= ?1) AS placed, (SELECT COALESCE(SUM(total), 0) FROM orders WHERE created_at >= ?1) AS value,
            (SELECT COUNT(*) FROM orders WHERE status = 'delivered' AND delivered_at >= ?1) AS delivered, (SELECT COALESCE(SUM(subtotal - discount), 0) FROM orders WHERE status = 'delivered' AND delivered_at >= ?1) AS sales,
            (SELECT COUNT(*) FROM orders WHERE status IN ('new', 'pending')) AS waiting,
            (SELECT COUNT(*) FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.is_active = 1 AND p.status = 'published' AND v.stock_qty <= v.low_stock_threshold) AS low`,
    from,
  );
  if (!row) return "no data";
  await writeMeta(app, "summary_day", String(today));
  await notify(app, {
    type: "daily_summary", title: "আজকের হিসাব", link: "/admin",
    body: [
      `নতুন অর্ডার ${formatNumber(row.placed)}টি, মূল্য ${formatTaka(row.value)}`,
      `ডেলিভারি ${formatNumber(row.delivered)}টি, বিক্রি ${formatTaka(row.sales)}`,
      `নিশ্চিত করা বাকি ${formatNumber(row.waiting)}টি, স্টক কম ${formatNumber(row.low)}টি`,
    ].join("\n"),
  });
  return "sent";
}

// ---------------------------------------------------------------------------------
// Backup download
// ---------------------------------------------------------------------------------

/** Password hashes, sessions and access tokens are never part of a download. */
export const BACKUP_TABLES = [
  "settings", "categories", "species", "topics", "products", "product_variants", "product_images", "product_species", "product_related", "product_videos", "media",
  "delivery_zones", "delivery_zone_districts", "payment_methods", "customers", "orders", "order_items", "order_events", "order_payments", "inventory_movements",
  "articles", "article_products", "article_videos", "videos", "faqs", "pages", "banners", "announcements", "home_sections", "reviews", "message_templates",
] as const;

const noteBackup = (app: App, actor: AdminUser) => audit(app, actor, { action: "backup.downloaded", entityType: "backup" });

/** Everything in one answer, read at one moment. Used when the browser has no JavaScript. */
export async function exportBackup(app: App, actor: AdminUser): Promise<{ madeAt: string; tables: Record<string, unknown[]> }> {
  const lists = await app.db.readAll<unknown[][]>(BACKUP_TABLES.map((table) => app.db.stmt(`SELECT * FROM ${table}`)));
  await noteBackup(app, actor);
  return { madeAt: new Date(app.now).toISOString(), tables: Object.fromEntries(BACKUP_TABLES.map((table, index) => [table, lists[index]!])) };
}

export interface BackupPart {
  rows: Array<Record<string, unknown>>;
  /** Where the next piece starts. Null when the table is complete. */
  next: number | null;
}

/**
 * One piece of one table. The dashboard asks for the pieces one after another and joins them in the
 * browser, so a backup stays far below the free plan's CPU limit however many orders there are.
 */
export async function backupPart(app: App, actor: AdminUser, table: string, after: number, size = 500): Promise<BackupPart | null> {
  if (!(BACKUP_TABLES as readonly string[]).includes(table)) return null;
  const rows = await app.db.all<{ row_no: number } & Record<string, unknown>>(`SELECT rowid AS row_no, * FROM ${table} WHERE rowid > ? ORDER BY rowid LIMIT ?`, after, size);
  if (table === BACKUP_TABLES[0] && after === 0) await noteBackup(app, actor);
  return { rows: rows.map(({ row_no: _, ...row }) => row), next: rows.length === size ? rows.at(-1)!.row_no : null };
}

export async function databaseSize(app: App): Promise<number | null> {
  const result = await app.db.stmt("SELECT 1").all();
  return typeof result.meta.size_after === "number" ? result.meta.size_after : null;
}
