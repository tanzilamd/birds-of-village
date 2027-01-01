/**
 * Turns the backup file from the dashboard into SQL for a NEW, empty database.
 *
 *   node scripts/restore-backup.ts birds-of-village-backup-2027-01-31.json restore.sql
 *   npx wrangler d1 migrations apply NEW-DATABASE --remote
 *   npx wrangler d1 execute NEW-DATABASE --remote --file=restore.sql
 *
 * The SQL stops by itself if the database already has orders, so it cannot wipe a working shop.
 * Admin accounts are not in the backup, on purpose: make the owner again at /admin/setup.
 * Pictures that were stored in D1 are not in the backup either. Pictures in R2 stay where they are.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

type Row = Record<string, unknown>;
export interface Backup {
  madeAt: string;
  tables: Record<string, Row[]>;
}

/** Parents come before children, so a row never points at something that is not there yet. */
const ORDER = [
  "settings", "media", "categories", "species", "topics", "products", "product_variants", "product_images", "product_species", "product_related", "delivery_zones", "delivery_zone_districts", "payment_methods",
  "customers", "orders", "order_items", "order_events", "order_payments", "inventory_movements", "articles", "videos", "product_videos", "article_products", "article_videos", "faqs", "pages", "banners", "announcements",
  "home_sections", "reviews", "message_templates",
];

/** These columns point at admin accounts, which are not in the backup. Names stay in the history. */
const PEOPLE = new Set(["admin_user_id", "reviewed_by", "created_by"]);

/**
 * The dashboard reads a backup in small pieces, so an order that arrived meanwhile may be in it by halves.
 * A row that points at something missing is left out, or loses only the pointer where that may be empty.
 */
const POINTERS = { order_id: "orders", customer_id: "customers", product_id: "products", variant_id: "product_variants" } as const;
const MAY_BE_EMPTY = new Set(["orders.customer_id", "order_items.product_id", "order_items.variant_id", "inventory_movements.order_id"]);

/** D1 accepts statements up to 100 KB, and a Bengali letter takes 3 bytes. Longer texts are added in pieces. */
const PIECE = 20_000;

const quote = (value: unknown): string => (value === null || value === undefined ? "NULL" : typeof value === "number" ? String(value) : `'${String(value).replaceAll("'", "''")}'`);
const name = (raw: string): string => {
  if (!/^[a-z_][a-z0-9_]*$/.test(raw)) throw new Error(`Unexpected name in the backup file: ${raw}`);
  return raw;
};

export function restoreSql(backup: Backup): string {
  const unknown = Object.keys(backup.tables).filter((table) => !ORDER.includes(table));
  if (unknown.length) throw new Error(`This script does not know these tables yet, add them to ORDER: ${unknown.join(", ")}`);
  const kept = new Set((backup.tables.media ?? []).filter((row) => row.storage === "r2").map((row) => row.id));
  const known = new Map(Object.values(POINTERS).map((table) => [table, new Set((backup.tables[table] ?? []).map((row) => row.id))]));
  const lines = [
    `-- Birds of Village, restored from the backup of ${new Date(backup.madeAt).toISOString()}`,
    "-- Stops here if the database already has orders: a value is never allowed to be empty.",
    "INSERT INTO meta (key, value) SELECT 'restore_guard', NULL FROM orders LIMIT 1;",
    ...[...ORDER].reverse().map((table) => `DELETE FROM ${table};`),
  ];
  for (const table of ORDER) {
    for (const source of backup.tables[table] ?? []) {
      if ((table === "media" && !kept.has(source.id)) || (table === "product_images" && !kept.has(source.media_id))) continue;
      const lost = Object.entries(POINTERS).filter(([column, parent]) => typeof source[column] === "number" && !known.get(parent)!.has(source[column])).map(([column]) => column);
      if (lost.some((column) => !MAY_BE_EMPTY.has(`${table}.${column}`))) continue;
      const row = Object.fromEntries(Object.entries(source).map(([column, value]) => [name(column), PEOPLE.has(column) || lost.includes(column) || (column === "media_id" && !kept.has(value)) ? null : value]));
      const long = Object.entries(row).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length > PIECE);
      for (const [column, value] of long) row[column] = value.slice(0, PIECE);
      lines.push(`INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).map(quote).join(", ")});`);
      const key = "id" in row ? "id" : "slug" in row ? "slug" : "code" in row ? "code" : "key";
      for (const [column, value] of long) for (let at = PIECE; at < value.length; at += PIECE) lines.push(`UPDATE ${table} SET ${column} = ${column} || ${quote(value.slice(at, at + PIECE))} WHERE ${key} = ${quote(row[key])};`);
    }
  }
  lines.push("UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'content_version';");
  return `${lines.join("\n")}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , from, to] = process.argv;
  if (!from || !to) {
    console.error("Usage: node scripts/restore-backup.ts BACKUP.json restore.sql");
    process.exit(1);
  }
  const backup = JSON.parse(readFileSync(from, "utf8")) as Backup;
  writeFileSync(to, restoreSql(backup));
  console.log(`Written: ${to}. ${backup.tables.orders?.length ?? 0} orders, ${backup.tables.products?.length ?? 0} products, ${backup.tables.customers?.length ?? 0} customers.`);
}
