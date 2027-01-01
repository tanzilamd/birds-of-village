import type { MediaRef } from "~/core/media";
import { slugify } from "~/core/text";
import type { AdminUser, App } from "../context.server";
import { mediaJson, parseMedia } from "../media-ref.server";
import { audit, auditStatement } from "./audit.server";
import { reindexProducts } from "./search.server";
import { freeSlug } from "./products.server";

/** Categories, bird species and guide topics share the same shape, so they share this code. */
export type TaxonomyTable = "categories" | "species" | "topics";

export interface TaxonomyRow {
  id: number;
  slug: string;
  name_bn: string;
  name_en: string;
  description_bn: string;
  description_en: string;
  art: string;
  image: MediaRef | null;
  media_id: string | null;
  sort_order: number;
  is_visible: number;
  used: number;
}

const USED: Record<TaxonomyTable, string> = {
  categories: "SELECT COUNT(*) FROM products x WHERE x.category_id = t.id AND x.status <> 'archived'",
  species: "SELECT COUNT(*) FROM product_species x WHERE x.species_id = t.id",
  topics: "SELECT (SELECT COUNT(*) FROM articles a WHERE a.topic_id = t.id) + (SELECT COUNT(*) FROM videos v WHERE v.topic_id = t.id)",
};

export async function listAllTaxonomy(app: App, table: TaxonomyTable): Promise<TaxonomyRow[]> {
  const rows = await app.db.all<Omit<TaxonomyRow, "image"> & { image: string | null }>(
    `SELECT t.*, ${mediaJson("m")} AS image, (${USED[table]}) AS used FROM ${table} t LEFT JOIN media m ON m.id = t.media_id ORDER BY t.sort_order, t.id`,
  );
  return rows.map((row) => ({ ...row, image: parseMedia(row.image) }));
}

export interface TaxonomyInput {
  id: number | null;
  slug: string;
  nameBn: string;
  nameEn: string;
  descriptionBn: string;
  descriptionEn: string;
  art: string;
  mediaId: string | null;
  isVisible: boolean;
}

export async function saveTaxonomy(app: App, actor: AdminUser, table: TaxonomyTable, input: TaxonomyInput): Promise<void> {
  const { db } = app;
  const slug = await freeSlug(app, table, input.slug || slugify(input.nameEn || input.nameBn), input.id);
  const values = {
    slug, name_bn: input.nameBn, name_en: input.nameEn, description_bn: input.descriptionBn, description_en: input.descriptionEn,
    art: input.art, media_id: input.mediaId, is_visible: input.isVisible,
  };
  if (input.id) await db.updateStmt(table, { id: input.id }, values).run();
  else {
    const last = await db.first<{ n: number }>(`SELECT COALESCE(MAX(sort_order), 0) + 10 AS n FROM ${table}`);
    await db.insertStmt(table, { ...values, sort_order: last?.n ?? 10 }).run();
  }
  if (table === "categories" && input.id) await reindexProducts(db, "p.category_id = ?", input.id);
  if (table === "species" && input.id) await reindexProducts(db, "p.id IN (SELECT product_id FROM product_species WHERE species_id = ?)", input.id);
  await audit(app, actor, { action: `${table}.saved`, entityType: table, entityId: input.id ?? "", summary: input.nameBn });
}

/** Products and guides in a deleted group are kept. They simply have no group until a new one is chosen. */
export async function deleteTaxonomy(app: App, actor: AdminUser, table: TaxonomyTable, id: number): Promise<void> {
  const affected = table === "topics" ? [] : await app.db.all<{ id: number }>(table === "categories" ? "SELECT id FROM products WHERE category_id = ?" : "SELECT product_id AS id FROM product_species WHERE species_id = ?", id);
  await app.db.batch([app.db.stmt(`DELETE FROM ${table} WHERE id = ?`, id), auditStatement(app, actor, { action: `${table}.deleted`, entityType: table, entityId: id })]);
  for (const row of affected) await reindexProducts(app.db, "p.id = ?", row.id);
}

export type Sortable = TaxonomyTable | "faqs" | "banners" | "announcements" | "home_sections" | "delivery_zones";
const KEY: Partial<Record<Sortable, string>> = { home_sections: "type" };

/** Moves one row up or down and renumbers the list, so gaps and duplicates never build up. */
export async function moveRow(app: App, table: Sortable, id: string | number, direction: "up" | "down"): Promise<void> {
  const key = KEY[table] ?? "id";
  const rows = await app.db.all<{ k: string | number }>(`SELECT ${key} AS k FROM ${table} ORDER BY sort_order, ${key}`);
  const order = rows.map((row) => row.k);
  const from = order.findIndex((value) => String(value) === String(id));
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= order.length) return;
  [order[from], order[to]] = [order[to]!, order[from]!];
  await app.db.batch(order.map((value, index) => app.db.stmt(`UPDATE ${table} SET sort_order = ? WHERE ${key} = ?`, (index + 1) * 10, value)));
}
