import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { getPlatformProxy } from "wrangler";
import { Db } from "~/server/db.server";
import { prepareDatabase } from "~/server/migrate.server";

interface TestDatabase {
  db: Db;
  bucket: R2Bucket;
  close: () => Promise<void>;
}

/** A real D1 database and R2 bucket in Cloudflare's local runtime, empty and in memory. */
export async function emptyDatabase(): Promise<TestDatabase> {
  const proxy = await getPlatformProxy<{ DB: D1Database; MEDIA: R2Bucket }>({ configPath: "tests/integration/wrangler.jsonc", persist: false, envFiles: [] });
  return { db: new Db(proxy.env.DB), bucket: proxy.env.MEDIA, close: () => proxy.dispose() };
}

export async function testDatabase(): Promise<TestDatabase> {
  const context = await emptyDatabase();
  await prepareDatabase(context.db);
  return context;
}

// ---------------------------------------------------------------------------------
// A small shop to test against
// ---------------------------------------------------------------------------------

import type { AdminUser, App, Env } from "~/server/context.server";
import { type ProductInput, saveProduct, type VariantInput } from "~/server/services/products.server";

export const OWNER: AdminUser = { id: 1, name: "মালিক", email: "owner@example.com", role: "owner" };

export interface TestApp extends App {
  /** Waits for work that would normally continue after the response. */
  settle: () => Promise<void>;
}

export function makeApp(db: Db, options: { env?: Partial<Env>; ip?: string; now?: number } = {}): TestApp {
  const jobs: Promise<unknown>[] = [];
  return {
    db,
    env: { DB: db.d1, ...options.env },
    origin: "https://shop.test",
    ip: options.ip ?? "203.0.113.5",
    now: options.now ?? Date.now(),
    later: (job) => void jobs.push(job),
    settle: async () => void (await Promise.all(jobs.splice(0))),
  };
}

export async function addOwner(db: Db): Promise<void> {
  await db.run("INSERT INTO admin_users (id, email, name, password_hash, role, created_at) VALUES (1, ?, ?, 'x', 'owner', 0) ON CONFLICT DO NOTHING", OWNER.email, OWNER.name);
}

export const variant = (values: Partial<VariantInput> = {}): VariantInput => ({
  id: null, sku: "", labelBn: "৫০০ গ্রাম", labelEn: "500 g", price: 200, salePrice: null, stock: 10, stockWas: null, lowStockThreshold: 2, isActive: true, ...values,
});

export const productInput = (values: Partial<ProductInput> = {}): ProductInput => ({
  id: null, slug: "", nameBn: "নমুনা দানা মিক্স", nameEn: "Sample seed mix", summaryBn: "", summaryEn: "", descriptionBn: "", descriptionEn: "", categoryId: null, status: "published", isFeatured: false,
  ingredientsBn: "", ingredientsEn: "", ingredientsVerified: false, usageBn: "", usageEn: "", usageVerified: false, speciesVerified: false, seoTitle: "", seoDescription: "",
  speciesIds: [], mediaIds: [], relatedIds: [], videoIds: [], articleIds: [], variants: [variant()], ...values,
});

export async function addProduct(app: App, values: Partial<ProductInput> = {}): Promise<{ id: number; slug: string; variants: Array<{ id: number; sku: string }> }> {
  const result = await saveProduct(app, OWNER, productInput(values));
  if (!result.ok) throw new Error(result.message);
  return { id: result.id, slug: result.slug, variants: await app.db.all("SELECT id, sku FROM product_variants WHERE product_id = ? ORDER BY sort_order", result.id) };
}

export const setFees = (db: Db, dhaka = 60, outside = 120) =>
  db.batch([db.stmt("UPDATE delivery_zones SET fee = ? WHERE name_en = 'Dhaka district'", dhaka), db.stmt("UPDATE delivery_zones SET fee = ? WHERE name_en = 'Outside Dhaka'", outside)]);

export const stockOf = async (db: Db, id: number) => (await db.first<{ stock_qty: number }>("SELECT stock_qty FROM product_variants WHERE id = ?", id))!.stock_qty;
