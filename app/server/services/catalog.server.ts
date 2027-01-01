import type { MediaRef } from "~/core/media";
import type { App } from "../context.server";
import { type Db, placeholders, type SqlValue } from "../db.server";
import { mediaJson, parseMedia } from "../media-ref.server";
import { addSearch } from "./search.server";

// ---------------------------------------------------------------------------------
// Product cards and lists
// ---------------------------------------------------------------------------------

export interface CardVariant {
  id: number;
  label_bn: string;
  label_en: string;
  price: number;
  sale_price: number | null;
  stock_qty: number;
}

export interface ProductCard {
  id: number;
  slug: string;
  name_bn: string;
  name_en: string;
  summary_bn: string;
  summary_en: string;
  art: string;
  category_bn: string;
  category_en: string;
  image: MediaRef | null;
  isNew: boolean;
  variants: CardVariant[];
}

interface CardRow extends Omit<ProductCard, "image" | "variants" | "isNew" | "art"> {
  art: string | null;
  image: string | null;
  published_at: number | null;
}

const NEW_FOR_MS = 21 * 86_400_000;

const CARD_COLUMNS = `p.id, p.slug, p.name_bn, p.name_en, p.summary_bn, p.summary_en, p.published_at, c.art, COALESCE(c.name_bn, '') AS category_bn, COALESCE(c.name_en, '') AS category_en,
  (SELECT ${mediaJson("m")} FROM product_images i JOIN media m ON m.id = i.media_id WHERE i.product_id = p.id ORDER BY i.sort_order LIMIT 1) AS image`;

/** A product is on sale in the shop when it is published and has at least one active size. */
const FROM_LIVE = `FROM products p LEFT JOIN categories c ON c.id = p.category_id
  JOIN (SELECT product_id, MIN(COALESCE(sale_price, price)) AS low_price, MAX(stock_qty) AS best_stock, MAX(sale_price IS NOT NULL) AS on_sale
        FROM product_variants WHERE is_active = 1 GROUP BY product_id) s ON s.product_id = p.id`;

async function toCards(app: App, rows: CardRow[]): Promise<ProductCard[]> {
  if (!rows.length) return [];
  const variants = await app.db.all<CardVariant & { product_id: number }>(
    `SELECT id, product_id, label_bn, label_en, price, sale_price, stock_qty FROM product_variants WHERE is_active = 1 AND product_id IN (${placeholders(rows)}) ORDER BY sort_order, id`,
    ...rows.map((row) => row.id),
  );
  return rows.map(({ published_at, image, art, ...row }) => ({
    ...row, art: art ?? "seed", image: parseMedia(image), isNew: published_at !== null && app.now - published_at < NEW_FOR_MS,
    variants: variants.filter((variant) => variant.product_id === row.id).map(({ product_id: _, ...variant }) => variant),
  }));
}

export type ProductSort = "relevance" | "new" | "price_low" | "price_high";
export const PRODUCT_SORTS: readonly ProductSort[] = ["relevance", "new", "price_low", "price_high"];

export interface ProductQuery {
  query?: string;
  category?: string;
  species?: string;
  sort?: ProductSort;
  inStock?: boolean;
  onSale?: boolean;
  page?: number;
  pageSize?: number;
}

export async function listProducts(app: App, options: ProductQuery): Promise<{ products: ProductCard[]; total: number }> {
  const { page = 1, pageSize = 24, sort = "relevance" } = options;
  const where = ["p.status = 'published'"];
  const params: SqlValue[] = [];
  const terms = addSearch(where, params, "p.search_text", options.query ?? "");
  if (options.category) {
    where.push("c.slug = ? AND c.is_visible = 1");
    params.push(options.category);
  }
  if (options.species) {
    where.push("p.species_verified = 1 AND EXISTS (SELECT 1 FROM product_species ps JOIN species sp ON sp.id = ps.species_id WHERE ps.product_id = p.id AND sp.slug = ?)");
    params.push(options.species);
  }
  if (options.inStock) where.push("s.best_stock > 0");
  if (options.onSale) where.push("s.on_sale = 1");
  const filter = `${FROM_LIVE} WHERE ${where.join(" AND ")}`;

  // Relevance: in-stock first, then name matches before description matches, then featured, then newest.
  const order: Record<ProductSort, string> = {
    relevance: `(s.best_stock > 0) DESC, ${terms.length ? "(INSTR(p.search_text, ?) <= LENGTH(p.name_bn || ' ' || p.name_en)) DESC, " : ""}p.is_featured DESC, p.published_at DESC, p.id DESC`,
    new: "p.published_at DESC, p.id DESC",
    price_low: "s.low_price, p.id DESC",
    price_high: "s.low_price DESC, p.id DESC",
  };
  const orderParams = sort === "relevance" && terms.length ? [terms[0]!] : [];
  const [rows, totals] = await app.db.readAll<[CardRow[], Array<{ n: number }>]>([
    app.db.stmt(`SELECT ${CARD_COLUMNS} ${filter} ORDER BY ${order[sort]} LIMIT ? OFFSET ?`, ...params, ...orderParams, pageSize, (page - 1) * pageSize),
    app.db.stmt(`SELECT COUNT(*) AS n ${filter}`, ...params),
  ]);
  return { products: await toCards(app, rows), total: totals[0]?.n ?? 0 };
}

export async function productsByIds(app: App, ids: number[]): Promise<ProductCard[]> {
  if (!ids.length) return [];
  const rows = await app.db.all<CardRow>(`SELECT ${CARD_COLUMNS} ${FROM_LIVE} WHERE p.status = 'published' AND p.id IN (${placeholders(ids)})`, ...ids);
  const cards = await toCards(app, rows);
  return ids.map((id) => cards.find((card) => card.id === id)).filter((card): card is ProductCard => Boolean(card));
}

export async function productsBySlugs(app: App, slugs: string[]): Promise<ProductCard[]> {
  if (!slugs.length) return [];
  return toCards(app, await app.db.all<CardRow>(`SELECT ${CARD_COLUMNS} ${FROM_LIVE} WHERE p.status = 'published' AND p.slug IN (${placeholders(slugs)})`, ...slugs));
}

export const featuredProducts = async (app: App, limit: number) =>
  toCards(app, await app.db.all<CardRow>(`SELECT ${CARD_COLUMNS} ${FROM_LIVE} WHERE p.status = 'published' AND p.is_featured = 1 ORDER BY (s.best_stock > 0) DESC, p.published_at DESC LIMIT ?`, limit));

export const newProducts = async (app: App, limit: number) =>
  toCards(app, await app.db.all<CardRow>(`SELECT ${CARD_COLUMNS} ${FROM_LIVE} WHERE p.status = 'published' ORDER BY p.published_at DESC, p.id DESC LIMIT ?`, limit));

export const offerProducts = async (app: App, limit: number) =>
  toCards(app, await app.db.all<CardRow>(`SELECT ${CARD_COLUMNS} ${FROM_LIVE} WHERE p.status = 'published' AND s.on_sale = 1 AND s.best_stock > 0 ORDER BY p.published_at DESC LIMIT ?`, limit));

/** Counts only parcels that were really delivered in the last 90 days, so the list is never a guess. */
export async function bestSellers(app: App, limit: number): Promise<ProductCard[]> {
  const rows = await app.db.all<{ product_id: number }>(
    `SELECT i.product_id FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id
     WHERE o.status = 'delivered' AND o.delivered_at > ? AND p.status = 'published' GROUP BY i.product_id ORDER BY SUM(i.qty) DESC LIMIT ?`,
    app.now - 90 * 86_400_000, limit,
  );
  return productsByIds(app, rows.map((row) => row.product_id));
}

// ---------------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------------

export interface TaxonomyItem {
  id: number;
  slug: string;
  name_bn: string;
  name_en: string;
  description_bn: string;
  description_en: string;
  art: string;
  image: MediaRef | null;
  products: number;
}

async function listTaxonomy(db: Db, table: "categories" | "species", countSql: string): Promise<TaxonomyItem[]> {
  const rows = await db.all<Omit<TaxonomyItem, "image"> & { image: string | null }>(
    `SELECT t.id, t.slug, t.name_bn, t.name_en, t.description_bn, t.description_en, t.art, ${mediaJson("m")} AS image, (${countSql}) AS products
     FROM ${table} t LEFT JOIN media m ON m.id = t.media_id WHERE t.is_visible = 1 ORDER BY t.sort_order, t.id`,
  );
  return rows.map((row) => ({ ...row, image: parseMedia(row.image) }));
}

export const listCategories = (db: Db) =>
  listTaxonomy(db, "categories", "SELECT COUNT(*) FROM products p WHERE p.category_id = t.id AND p.status = 'published' AND EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active = 1)");

export const listSpecies = (db: Db) =>
  listTaxonomy(db, "species", "SELECT COUNT(*) FROM product_species ps JOIN products p ON p.id = ps.product_id WHERE ps.species_id = t.id AND p.status = 'published' AND p.species_verified = 1");

// ---------------------------------------------------------------------------------
// One product
// ---------------------------------------------------------------------------------

export interface ProductRow {
  id: number;
  slug: string;
  name_bn: string;
  name_en: string;
  summary_bn: string;
  summary_en: string;
  description_bn: string;
  description_en: string;
  category_id: number | null;
  status: "draft" | "published" | "archived";
  is_featured: number;
  ingredients_bn: string;
  ingredients_en: string;
  ingredients_verified: number;
  usage_bn: string;
  usage_en: string;
  usage_verified: number;
  species_verified: number;
  seo_title: string;
  seo_description: string;
  created_at: number;
  updated_at: number;
  published_at: number | null;
}

export interface ProductVariant extends CardVariant {
  sku: string;
}

export interface ProductDetail {
  product: ProductRow;
  category: { slug: string; name_bn: string; name_en: string; art: string } | null;
  variants: ProductVariant[];
  images: MediaRef[];
  species: Array<{ slug: string; name_bn: string; name_en: string; art: string }>;
}

export async function getProduct(app: App, slug: string, options: { includeHidden?: boolean } = {}): Promise<ProductDetail | null> {
  const { db } = app;
  const product = await db.first<ProductRow>(`SELECT * FROM products WHERE slug = ? ${options.includeHidden ? "" : "AND status = 'published'"}`, slug);
  if (!product) return null;
  const [categories, variants, images, species] = await db.readAll<[NonNullable<ProductDetail["category"]>[], ProductVariant[], Array<{ image: string }>, ProductDetail["species"]]>([
    db.stmt("SELECT slug, name_bn, name_en, art FROM categories WHERE id = ?", product.category_id),
    db.stmt("SELECT id, sku, label_bn, label_en, price, sale_price, stock_qty FROM product_variants WHERE product_id = ? AND is_active = 1 ORDER BY sort_order, id", product.id),
    db.stmt(`SELECT ${mediaJson("m")} AS image FROM product_images i JOIN media m ON m.id = i.media_id WHERE i.product_id = ? ORDER BY i.sort_order`, product.id),
    db.stmt("SELECT s.slug, s.name_bn, s.name_en, s.art FROM product_species ps JOIN species s ON s.id = ps.species_id WHERE ps.product_id = ? AND s.is_visible = 1 ORDER BY s.sort_order", product.id),
  ]);
  if (!variants.length && !options.includeHidden) return null;
  // Unverified facts are removed here, on the server, so they never reach a customer's browser.
  if (!product.ingredients_verified) product.ingredients_bn = product.ingredients_en = "";
  if (!product.usage_verified) product.usage_bn = product.usage_en = "";
  return {
    product, variants, category: categories[0] ?? null, species: product.species_verified ? species : [],
    images: images.map((row) => parseMedia(row.image)).filter((image): image is MediaRef => image !== null),
  };
}

/** The owner's own choices first, then others from the same category. */
export async function relatedProducts(app: App, product: Pick<ProductRow, "id" | "category_id">, limit = 4): Promise<ProductCard[]> {
  const rows = await app.db.all<{ id: number }>(
    `SELECT id FROM (
       SELECT r.related_id AS id, 0 AS rank, r.sort_order AS position FROM product_related r WHERE r.product_id = ?
       UNION ALL
       SELECT p.id, 1, -p.published_at FROM products p WHERE p.category_id = ? AND p.id <> ? AND p.status = 'published'
     ) GROUP BY id ORDER BY MIN(rank), MIN(position) LIMIT ?`,
    product.id, product.category_id, product.id, limit * 2,
  );
  return (await productsByIds(app, rows.map((row) => row.id))).slice(0, limit);
}
