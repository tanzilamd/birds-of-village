import type { D1PreparedStatement } from "@cloudflare/workers-types";
import type { MediaRef } from "~/core/media";
import { slugify } from "~/core/text";
import type { AdminUser, App } from "../context.server";
import { randomString } from "../crypto.server";
import { constraintFailed, placeholders, type SqlValue } from "../db.server";
import { mediaJson, parseMedia } from "../media-ref.server";
import { audit, auditStatement } from "./audit.server";
import type { ProductRow } from "./catalog.server";
import { addSearch, reindexProducts } from "./search.server";

export interface VariantInput {
  id: number | null;
  sku: string;
  labelBn: string;
  labelEn: string;
  price: number;
  salePrice: number | null;
  stock: number;
  /** Stock that was on screen when the form was opened. null for a new size. */
  stockWas: number | null;
  lowStockThreshold: number;
  isActive: boolean;
}

export interface ProductInput {
  id: number | null;
  slug: string;
  nameBn: string;
  nameEn: string;
  summaryBn: string;
  summaryEn: string;
  descriptionBn: string;
  descriptionEn: string;
  categoryId: number | null;
  status: "draft" | "published" | "archived";
  isFeatured: boolean;
  ingredientsBn: string;
  ingredientsEn: string;
  ingredientsVerified: boolean;
  usageBn: string;
  usageEn: string;
  usageVerified: boolean;
  speciesVerified: boolean;
  seoTitle: string;
  seoDescription: string;
  speciesIds: number[];
  mediaIds: string[];
  relatedIds: number[];
  videoIds: number[];
  articleIds: number[];
  variants: VariantInput[];
}

export type SaveResult = { ok: true; id: number; slug: string } | { ok: false; field: string; message: string };

export const newSku = (): string => `BV${randomString(5, "0123456789")}`;

/** Adds -2, -3 and so on until the address is free. */
export async function freeSlug(app: App, table: "products" | "articles" | "categories" | "species" | "topics", wanted: string, exceptId: number | null): Promise<string> {
  const base = wanted || `item-${randomString(6, "0123456789")}`;
  const taken = new Set((await app.db.all<{ slug: string }>(`SELECT slug FROM ${table} WHERE (slug = ? OR INSTR(slug, ?) = 1) AND id <> ?`, base, `${base}-`, exceptId ?? 0)).map((row) => row.slug));
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

export async function saveProduct(app: App, actor: AdminUser, input: ProductInput): Promise<SaveResult> {
  const { db, now } = app;
  const active = input.variants.filter((variant) => variant.isActive);
  if (input.status === "published") {
    if (!active.length) return { ok: false, field: "variants", message: "প্রকাশ করতে অন্তত একটি চালু সাইজ ও দাম দিন" };
    if (active.some((variant) => variant.price <= 0)) return { ok: false, field: "variants", message: "প্রকাশ করতে প্রতিটি চালু সাইজের দাম দিন" };
  }
  if (!input.variants.length) return { ok: false, field: "variants", message: "অন্তত একটি সাইজ রাখুন" };

  const slug = await freeSlug(app, "products", input.slug || slugify(input.nameEn || input.nameBn), input.id);
  const existing = input.id ? await db.first<ProductRow>("SELECT * FROM products WHERE id = ?", input.id) : null;
  if (input.id && !existing) return { ok: false, field: "_form", message: "পণ্যটি পাওয়া যায়নি" };

  const values: Record<string, SqlValue> = {
    slug, name_bn: input.nameBn, name_en: input.nameEn, summary_bn: input.summaryBn, summary_en: input.summaryEn, description_bn: input.descriptionBn, description_en: input.descriptionEn,
    category_id: input.categoryId, status: input.status, is_featured: input.isFeatured, ingredients_bn: input.ingredientsBn, ingredients_en: input.ingredientsEn, ingredients_verified: input.ingredientsVerified,
    usage_bn: input.usageBn, usage_en: input.usageEn, usage_verified: input.usageVerified, species_verified: input.speciesVerified, seo_title: input.seoTitle, seo_description: input.seoDescription,
    updated_at: now, published_at: existing?.published_at ?? (input.status === "published" ? now : null),
  };
  const product = "(SELECT id FROM products WHERE slug = ?)";
  const statements: D1PreparedStatement[] = [existing ? db.updateStmt("products", { id: existing.id }, values) : db.insertStmt("products", { ...values, created_at: now })];

  if (existing) {
    const kept = input.variants.map((variant) => variant.id).filter((id): id is number => id !== null);
    const gone = `product_id = ? ${kept.length ? `AND id NOT IN (${placeholders(kept)})` : ""}`;
    statements.push(
      // Sizes that were ever ordered are only switched off, so old orders and stock history stay readable.
      db.stmt(`DELETE FROM product_variants WHERE ${gone} AND NOT EXISTS (SELECT 1 FROM order_items i WHERE i.variant_id = product_variants.id)`, existing.id, ...kept),
      db.stmt(`UPDATE product_variants SET is_active = 0 WHERE ${gone}`, existing.id, ...kept),
      ...["product_species", "product_images", "product_related", "product_videos", "article_products"].map((table) => db.stmt(`DELETE FROM ${table} WHERE product_id = ?`, existing.id)),
    );
  }

  input.variants.forEach((variant, index) => {
    const sku = variant.sku || newSku();
    const columns = {
      sku, label_bn: variant.labelBn, label_en: variant.labelEn, price: variant.price, sale_price: variant.salePrice,
      low_stock_threshold: variant.lowStockThreshold, is_active: variant.isActive, sort_order: index,
    };
    if (variant.id !== null && existing) {
      statements.push(db.updateStmt("product_variants", { id: variant.id, product_id: existing.id }, columns));
      if (variant.stockWas !== null && variant.stock !== variant.stockWas) {
        const delta = variant.stock - variant.stockWas;
        statements.push(
          db.stmt(
            `INSERT INTO inventory_movements (variant_id, delta, balance_after, reason, note, admin_user_id, created_at)
             VALUES (?, ?, (SELECT stock_qty + ? FROM product_variants WHERE id = ? AND stock_qty = ?), ?, 'পণ্যের পাতা থেকে', ?, ?)`,
            variant.id, delta, delta, variant.id, variant.stockWas, delta > 0 ? "restock" : "correction", actor.id, now,
          ),
          db.stmt("UPDATE product_variants SET stock_qty = stock_qty + ? WHERE id = ?", delta, variant.id),
        );
      }
    } else {
      statements.push(
        db.stmt(
          `INSERT INTO product_variants (product_id, sku, label_bn, label_en, price, sale_price, stock_qty, low_stock_threshold, is_active, sort_order) VALUES (${product}, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          slug, sku, variant.labelBn, variant.labelEn, variant.price, variant.salePrice, variant.stock, variant.lowStockThreshold, variant.isActive, index,
        ),
      );
      if (variant.stock > 0) {
        statements.push(db.stmt("INSERT INTO inventory_movements (variant_id, delta, balance_after, reason, admin_user_id, created_at) SELECT id, stock_qty, stock_qty, 'initial', ?, ? FROM product_variants WHERE sku = ?", actor.id, now, sku));
      }
    }
  });

  const link = (sql: string, ids: Array<string | number>) => ids.forEach((id, index) => statements.push(db.stmt(sql, slug, id, index)));
  link(`INSERT OR IGNORE INTO product_images (product_id, media_id, sort_order) VALUES (${product}, ?, ?)`, input.mediaIds);
  link(`INSERT OR IGNORE INTO product_related (product_id, related_id, sort_order) VALUES (${product}, ?, ?)`, input.relatedIds.filter((id) => id !== input.id));
  for (const id of input.speciesIds) statements.push(db.stmt(`INSERT OR IGNORE INTO product_species (product_id, species_id) VALUES (${product}, ?)`, slug, id));
  for (const id of input.videoIds) statements.push(db.stmt(`INSERT OR IGNORE INTO product_videos (product_id, video_id) VALUES (${product}, ?)`, slug, id));
  for (const id of input.articleIds) statements.push(db.stmt(`INSERT OR IGNORE INTO article_products (product_id, article_id) VALUES (${product}, ?)`, slug, id));

  try {
    await db.batch(statements);
  } catch (error) {
    if (constraintFailed(error, "product_variants.sku")) return { ok: false, field: "variants", message: "এই SKU আগে থেকেই আছে। আলাদা SKU দিন" };
    if (constraintFailed(error, "sale_price_below_price")) return { ok: false, field: "variants", message: "ছাড়ের দাম আসল দামের চেয়ে কম হতে হবে" };
    if (constraintFailed(error, "inventory_movements.balance_after")) return { ok: false, field: "variants", message: "এর মধ্যে স্টক বদলে গেছে। পাতাটি নতুন করে খুলে আবার চেষ্টা করুন" };
    throw error;
  }
  const saved = await db.first<{ id: number }>("SELECT id FROM products WHERE slug = ?", slug);
  const id = saved!.id;
  await reindexProducts(db, "p.id = ?", id);
  await audit(app, actor, { action: existing ? "product.updated" : "product.created", entityType: "product", entityId: id, summary: `${input.nameBn} (${input.status})` });
  return { ok: true, id, slug };
}

export async function duplicateProduct(app: App, actor: AdminUser, id: number): Promise<number | null> {
  const source = await getProductForEdit(app, id);
  if (!source) return null;
  const { product } = source;
  const result = await saveProduct(app, actor, {
    id: null, slug: "", nameBn: `${product.name_bn} (কপি)`, nameEn: product.name_en ? `${product.name_en} copy` : "", summaryBn: product.summary_bn, summaryEn: product.summary_en,
    descriptionBn: product.description_bn, descriptionEn: product.description_en, categoryId: product.category_id, status: "draft", isFeatured: false,
    ingredientsBn: product.ingredients_bn, ingredientsEn: product.ingredients_en, ingredientsVerified: false, usageBn: product.usage_bn, usageEn: product.usage_en, usageVerified: false,
    speciesVerified: false, seoTitle: "", seoDescription: "", speciesIds: source.speciesIds, mediaIds: source.images.map((image) => image.id), relatedIds: source.relatedIds, videoIds: source.videoIds, articleIds: source.articleIds,
    variants: source.variants.map((variant) => ({ id: null, sku: "", labelBn: variant.label_bn, labelEn: variant.label_en, price: variant.price, salePrice: variant.sale_price, stock: 0, stockWas: null, lowStockThreshold: variant.low_stock_threshold, isActive: variant.is_active === 1 })),
  });
  return result.ok ? result.id : null;
}

/** Products that appear in an order are archived instead, so past orders keep their link. */
export async function deleteProduct(app: App, actor: AdminUser, id: number): Promise<"deleted" | "archived"> {
  const ordered = await app.db.count("SELECT COUNT(*) AS n FROM order_items WHERE product_id = ?", id);
  await app.db.batch([
    ordered ? app.db.stmt("UPDATE products SET status = 'archived', is_featured = 0, updated_at = ? WHERE id = ?", app.now, id) : app.db.stmt("DELETE FROM products WHERE id = ?", id),
    auditStatement(app, actor, { action: ordered ? "product.archived" : "product.deleted", entityType: "product", entityId: id }),
  ]);
  return ordered ? "archived" : "deleted";
}

export type BulkAction = "publish" | "draft" | "archive" | "feature" | "unfeature" | "confirm_birds";

export async function bulkProducts(app: App, actor: AdminUser, ids: number[], action: BulkAction): Promise<{ changed: number; skipped: number }> {
  const wanted = ids.slice(0, 80);
  if (!wanted.length) return { changed: 0, skipped: 0 };
  const list = placeholders(wanted);
  const sql: Record<BulkAction, string> = {
    // Publishing skips products that still have no price, the same rule as the product form.
    publish: `UPDATE products SET status = 'published', published_at = COALESCE(published_at, ${app.now}), updated_at = ${app.now} WHERE id IN (${list}) AND status <> 'published'
              AND EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = products.id AND v.is_active = 1)
              AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = products.id AND v.is_active = 1 AND v.price <= 0)`,
    draft: `UPDATE products SET status = 'draft', updated_at = ${app.now} WHERE id IN (${list})`,
    archive: `UPDATE products SET status = 'archived', is_featured = 0, updated_at = ${app.now} WHERE id IN (${list})`,
    feature: `UPDATE products SET is_featured = 1 WHERE id IN (${list})`,
    unfeature: `UPDATE products SET is_featured = 0 WHERE id IN (${list})`,
    confirm_birds: `UPDATE products SET species_verified = 1, updated_at = ${app.now} WHERE id IN (${list}) AND species_verified = 0 AND EXISTS (SELECT 1 FROM product_species ps WHERE ps.product_id = products.id)`,
  };
  const { changes } = await app.db.run(sql[action], ...wanted);
  // Bird names can be searched only once they are confirmed.
  if (action === "confirm_birds" && changes) await reindexProducts(app.db, `p.id IN (${list})`, ...wanted);
  await audit(app, actor, { action: `product.bulk_${action}`, entityType: "product", summary: `${changes}টি পণ্য` });
  return { changed: changes, skipped: wanted.length - changes };
}

// ---------------------------------------------------------------------------------
// Reading for the admin area
// ---------------------------------------------------------------------------------

export interface AdminVariant {
  id: number;
  sku: string;
  label_bn: string;
  label_en: string;
  price: number;
  sale_price: number | null;
  stock_qty: number;
  low_stock_threshold: number;
  is_active: number;
}

export interface ProductForEdit {
  product: ProductRow;
  variants: AdminVariant[];
  images: MediaRef[];
  speciesIds: number[];
  relatedIds: number[];
  videoIds: number[];
  articleIds: number[];
  timesOrdered: number;
}

export async function getProductForEdit(app: App, id: number): Promise<ProductForEdit | null> {
  const { db } = app;
  const product = await db.first<ProductRow>("SELECT * FROM products WHERE id = ?", id);
  if (!product) return null;
  const [variants, images, species, related, videos, articles, ordered] = await db.readAll<[AdminVariant[], Array<{ image: string }>, Array<{ id: number }>, Array<{ id: number }>, Array<{ id: number }>, Array<{ id: number }>, Array<{ n: number }>]>([
    db.stmt("SELECT id, sku, label_bn, label_en, price, sale_price, stock_qty, low_stock_threshold, is_active FROM product_variants WHERE product_id = ? ORDER BY is_active DESC, sort_order, id", id),
    db.stmt(`SELECT ${mediaJson("m")} AS image FROM product_images i JOIN media m ON m.id = i.media_id WHERE i.product_id = ? ORDER BY i.sort_order`, id),
    db.stmt("SELECT species_id AS id FROM product_species WHERE product_id = ?", id),
    db.stmt("SELECT related_id AS id FROM product_related WHERE product_id = ? ORDER BY sort_order", id),
    db.stmt("SELECT video_id AS id FROM product_videos WHERE product_id = ?", id),
    db.stmt("SELECT article_id AS id FROM article_products WHERE product_id = ?", id),
    db.stmt("SELECT COUNT(*) AS n FROM order_items WHERE product_id = ?", id),
  ]);
  const ids = (rows: Array<{ id: number }>) => rows.map((row) => row.id);
  return {
    product, variants, images: images.map((row) => parseMedia(row.image)).filter((image): image is MediaRef => image !== null),
    speciesIds: ids(species), relatedIds: ids(related), videoIds: ids(videos), articleIds: ids(articles), timesOrdered: ordered[0]?.n ?? 0,
  };
}

export interface AdminProductRow {
  id: number;
  slug: string;
  name_bn: string;
  status: ProductRow["status"];
  is_featured: number;
  /** 1 when birds were chosen but the owner has not confirmed that they suit the product. */
  birds_unconfirmed: number;
  category: string;
  art: string;
  image: MediaRef | null;
  low_price: number | null;
  high_price: number | null;
  stock: number;
  low: number;
  sizes: number;
}

export async function listAdminProducts(app: App, options: { query: string; status: string; categoryId: number | null; page: number; pageSize: number }): Promise<{ rows: AdminProductRow[]; total: number }> {
  const where: string[] = [];
  const params: SqlValue[] = [];
  if (["draft", "published", "archived"].includes(options.status)) {
    where.push("p.status = ?");
    params.push(options.status);
  } else where.push("p.status <> 'archived'");
  if (options.categoryId) {
    where.push("p.category_id = ?");
    params.push(options.categoryId);
  }
  addSearch(where, params, "p.search_text", options.query);
  const filter = `WHERE ${where.join(" AND ")}`;
  const [rows, totals] = await app.db.readAll<[Array<Omit<AdminProductRow, "image"> & { image: string | null }>, Array<{ n: number }>]>([
    app.db.stmt(
      `SELECT p.id, p.slug, p.name_bn, p.status, p.is_featured, (p.species_verified = 0 AND EXISTS (SELECT 1 FROM product_species ps WHERE ps.product_id = p.id)) AS birds_unconfirmed, COALESCE(c.name_bn, '') AS category, COALESCE(c.art, 'seed') AS art,
              (SELECT ${mediaJson("m")} FROM product_images i JOIN media m ON m.id = i.media_id WHERE i.product_id = p.id ORDER BY i.sort_order LIMIT 1) AS image,
              s.low_price, s.high_price, COALESCE(s.stock, 0) AS stock, COALESCE(s.low, 0) AS low, COALESCE(s.sizes, 0) AS sizes
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN (SELECT product_id, MIN(COALESCE(sale_price, price)) AS low_price, MAX(COALESCE(sale_price, price)) AS high_price, SUM(stock_qty) AS stock, SUM(stock_qty <= low_stock_threshold) AS low, COUNT(*) AS sizes
                  FROM product_variants WHERE is_active = 1 GROUP BY product_id) s ON s.product_id = p.id
       ${filter} ORDER BY p.updated_at DESC, p.id DESC LIMIT ? OFFSET ?`,
      ...params, options.pageSize, (options.page - 1) * options.pageSize,
    ),
    app.db.stmt(`SELECT COUNT(*) AS n FROM products p ${filter}`, ...params),
  ]);
  return { rows: rows.map((row) => ({ ...row, image: parseMedia(row.image) })), total: totals[0]?.n ?? 0 };
}

export interface PickerItem {
  id: number;
  label: string;
  hint: string;
}

/** Short lists for "choose related ..." boxes in the admin forms. */
export async function pickerLists(app: App): Promise<{ products: PickerItem[]; videos: PickerItem[]; articles: PickerItem[] }> {
  const [products, videos, articles] = await app.db.readAll<[PickerItem[], PickerItem[], PickerItem[]]>([
    app.db.stmt("SELECT p.id, p.name_bn AS label, COALESCE(c.name_bn, '') AS hint FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.status <> 'archived' ORDER BY p.name_bn LIMIT 1000"),
    app.db.stmt("SELECT v.id, v.title_bn AS label, COALESCE(t.name_bn, '') AS hint FROM videos v LEFT JOIN topics t ON t.id = v.topic_id ORDER BY v.published_at DESC LIMIT 1000"),
    app.db.stmt("SELECT id, title_bn AS label, CASE WHEN status = 'published' THEN 'প্রকাশিত' ELSE 'খসড়া' END AS hint FROM articles WHERE status <> 'archived' ORDER BY title_bn LIMIT 1000"),
  ]);
  return { products, videos, articles };
}

export interface SellableVariant {
  id: number;
  name: string;
  label: string;
  sku: string;
  price: number;
  stock: number;
}

/** Everything that can be put on an order taken by phone or Messenger. */
export const listSellable = (app: App) =>
  app.db.all<SellableVariant>(
    `SELECT v.id, p.name_bn AS name, v.label_bn AS label, v.sku, COALESCE(v.sale_price, v.price) AS price, v.stock_qty AS stock
     FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.is_active = 1 AND p.status = 'published' ORDER BY p.name_bn, v.sort_order LIMIT 2000`,
  );
