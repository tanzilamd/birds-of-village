import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "~/server/db.server";
import * as catalog from "~/server/services/catalog.server";
import { quoteCart } from "~/server/services/cart.server";
import { applyImport, exportProducts, importParts, planImport } from "~/server/services/import.server";
import { adjustStock } from "~/server/services/inventory.server";
import { placeOrder } from "~/server/services/orders.server";
import * as products from "~/server/services/products.server";
import { deleteTaxonomy, listAllTaxonomy, moveRow, saveTaxonomy } from "~/server/services/taxonomy.server";
import { addOwner, addProduct, makeApp, OWNER, productInput, setFees, stockOf, type TestApp, testDatabase, variant } from "./helpers";

let db: Db;
let app: TestApp;
let close: () => Promise<void>;
const idOf = async (table: string, slug: string) => (await db.first<{ id: number }>(`SELECT id FROM ${table} WHERE slug = ?`, slug))!.id;

beforeAll(async () => {
  ({ db, close } = await testDatabase());
  app = makeApp(db);
  await addOwner(db);
  await setFees(db);
});
afterAll(() => close());

describe("shop listing", () => {
  let budgie: number;
  let food: number;
  beforeAll(async () => {
    budgie = await idOf("species", "budgerigar");
    food = await idOf("categories", "budgerigar-food");
    await addProduct(app, { nameBn: "বাজরিগার দানা মিক্স", nameEn: "Budgie seed mix", categoryId: food, speciesIds: [budgie], speciesVerified: true, variants: [variant({ price: 300 }), variant({ labelBn: "১ কেজি", price: 550, stock: 0 })] });
    await addProduct(app, { nameBn: "সাধারণ দানা", nameEn: "Plain seed", categoryId: food, speciesIds: [budgie], speciesVerified: false, variants: [variant({ price: 100, stock: 0 })] });
    await addProduct(app, { nameBn: "মাটির হাঁড়ি", nameEn: "Clay nest pot", categoryId: await idOf("categories", "breeding-products"), isFeatured: true, variants: [variant({ labelBn: "", price: 90, salePrice: 75 })] });
    await addProduct(app, { nameBn: "লুকানো পণ্য", status: "draft" });
  });
  const names = async (options: catalog.ProductQuery) => (await catalog.listProducts(app, options)).products.map((product) => product.name_en);

  it("shows only published products", async () => {
    const { products: list, total } = await catalog.listProducts(app, {});
    expect(total).toBe(3);
    expect(list.map((product) => product.name_bn)).not.toContain("লুকানো পণ্য");
  });
  it("searches in Bengali and English, any word order, and treats wildcards as text", async () => {
    expect(await names({ query: "মিক্স বাজরিগার" })).toEqual(["Budgie seed mix"]);
    expect(await names({ query: "CLAY pot" })).toEqual(["Clay nest pot"]);
    expect(await names({ query: "হাঁ\u09DCি" })).toEqual(["Clay nest pot"]);
    expect(await names({ query: "%" })).toEqual([]);
    expect(await names({ query: "' OR '1'='1" })).toEqual([]);
  });
  it("copes with search words of any length", async () => {
    const long = "অতিরিক্তলম্বাএকটিশব্দযাকেউলেখেনাকিন্তুকপিহয়েআসতেপারে";
    expect((await catalog.listProducts(app, { query: long })).total).toBe(0);
    expect((await products.listAdminProducts(app, { query: long, status: "", categoryId: null, page: 1, pageSize: 10 })).total).toBe(0);
    const name = "Very long product name that goes far beyond fifty characters in its web address";
    const first = await products.saveProduct(app, OWNER, productInput({ nameEn: name }));
    const second = await products.saveProduct(app, OWNER, productInput({ nameEn: name }));
    expect(first.ok && second.ok && first.slug !== second.slug).toBe(true);
    for (const saved of [first, second]) if (saved.ok) await products.deleteProduct(app, OWNER, saved.id);
  });
  it("filters by category, bird, stock and offer", async () => {
    expect(await names({ category: "breeding-products" })).toEqual(["Clay nest pot"]);
    expect(await names({ species: "budgerigar" })).toEqual(["Budgie seed mix"]);
    expect((await names({ inStock: true })).sort()).toEqual(["Budgie seed mix", "Clay nest pot"]);
    expect(await names({ onSale: true })).toEqual(["Clay nest pot"]);
  });
  it("sorts by the price really charged and puts sold-out items last by default", async () => {
    expect(await names({ sort: "price_low" })).toEqual(["Clay nest pot", "Plain seed", "Budgie seed mix"]);
    expect(await names({ sort: "price_high" })).toEqual(["Budgie seed mix", "Plain seed", "Clay nest pot"]);
    expect((await names({})).at(-1)).toBe("Plain seed");
  });
  it("splits into pages without repeats", async () => {
    const pages = await Promise.all([1, 2, 3].map((page) => catalog.listProducts(app, { page, pageSize: 1, sort: "new" })));
    expect(new Set(pages.flatMap((page) => page.products.map((product) => product.id))).size).toBe(3);
  });
  it("finds products by a renamed category", async () => {
    const row = (await listAllTaxonomy(app, "categories")).find((item) => item.slug === "breeding-products")!;
    await saveTaxonomy(app, OWNER, "categories", { id: row.id, slug: row.slug, nameBn: "ডিম পাড়ার জিনিস", nameEn: "Egg things", descriptionBn: "", descriptionEn: "", art: row.art, mediaId: null, isVisible: true });
    expect(await names({ query: "ডিম পাড়ার" })).toEqual(["Clay nest pot"]);
  });
});

describe("product page", () => {
  it("never sends unverified facts to the browser", async () => {
    const base = { nameBn: "যাচাই পরীক্ষা", ingredientsBn: "গোপন উপাদান", usageBn: "গোপন ব্যবহার", speciesIds: [await idOf("species", "lovebird")] };
    const hidden = await addProduct(app, base);
    expect(JSON.stringify(await catalog.getProduct(app, hidden.slug))).not.toMatch(/গোপন|লাভবার্ড/);
    const shown = await addProduct(app, { ...base, ingredientsVerified: true, usageVerified: true, speciesVerified: true });
    const detail = (await catalog.getProduct(app, shown.slug))!;
    expect(detail.product.ingredients_bn).toBe("গোপন উপাদান");
    expect(detail.species.map((item) => item.slug)).toEqual(["lovebird"]);
  });
  it("hides drafts from customers but not from a preview", async () => {
    const draft = await addProduct(app, { nameBn: "খসড়া", status: "draft" });
    expect(await catalog.getProduct(app, draft.slug)).toBeNull();
    expect(await catalog.getProduct(app, draft.slug, { includeHidden: true })).not.toBeNull();
  });
});

describe("saving products", () => {
  it("gives every product its own address and code", async () => {
    const [a, b] = [await addProduct(app, { nameEn: "Same name" }), await addProduct(app, { nameEn: "Same name" })];
    expect([a.slug, b.slug]).toEqual(["same-name", "same-name-2"]);
    expect(a.variants[0]!.sku).toMatch(/^BV\d{5}$/);
  });
  it("explains what is wrong instead of failing", async () => {
    const taken = await addProduct(app, { variants: [variant({ sku: "TAKEN-1" })] });
    expect(taken.variants[0]!.sku).toBe("TAKEN-1");
    expect(await products.saveProduct(app, OWNER, productInput({ variants: [variant({ sku: "taken-1" })] }))).toMatchObject({ ok: false, field: "variants" });
    expect(await products.saveProduct(app, OWNER, productInput({ variants: [variant({ price: 100, salePrice: 100 })] }))).toMatchObject({ ok: false, message: expect.stringContaining("ছাড়ের দাম") });
    expect(await products.saveProduct(app, OWNER, productInput({ variants: [variant({ price: 0 })] }))).toMatchObject({ ok: false });
    expect(await products.saveProduct(app, OWNER, productInput({ variants: [] }))).toMatchObject({ ok: false });
  });
  it("keeps a removed size that was ordered, and deletes one that never was", async () => {
    const product = await addProduct(app, { variants: [variant({ sku: "KEEP-A" }), variant({ sku: "KEEP-B" }), variant({ sku: "KEEP-C" })] });
    const [a, b, c] = product.variants;
    await placeOrder(app, { lines: [{ variantId: b!.id, qty: 1, seenPrice: 200 }], customer: { name: "ক", phone: "01712345678", district: "dhaka", area: "", address: "ঠিকানা", note: "" }, paymentMethod: "cod", payment: null, idempotencyKey: "keep-1", locale: "bn", expectedTotal: null, source: "web", accessTokenHash: null });
    const edit = productInput({ id: product.id, variants: [variant({ id: a!.id, sku: "KEEP-A", stock: 10, stockWas: 10 })] });
    expect((await products.saveProduct(app, OWNER, edit)).ok).toBe(true);
    expect(await db.first("SELECT is_active FROM product_variants WHERE id = ?", b!.id)).toEqual({ is_active: 0 });
    expect(await db.first("SELECT 1 FROM product_variants WHERE id = ?", c!.id)).toBeNull();
    expect(await products.deleteProduct(app, OWNER, product.id)).toBe("archived");
    expect(await products.deleteProduct(app, OWNER, (await addProduct(app)).id)).toBe("deleted");
  });
  it("refuses a stock figure that was out of date when the form was sent", async () => {
    const product = await addProduct(app, { variants: [variant({ sku: "RACE-1", stock: 10 })] });
    const id = product.variants[0]!.id;
    await adjustStock(app, OWNER, { variantId: id, mode: "remove", amount: 3, reason: "damage", note: "" });
    const stale = productInput({ id: product.id, variants: [variant({ id, sku: "RACE-1", stock: 12, stockWas: 10 })] });
    expect(await products.saveProduct(app, OWNER, stale)).toMatchObject({ ok: false, message: expect.stringContaining("স্টক বদলে গেছে") });
    expect(await stockOf(db, id)).toBe(7);
    expect((await products.saveProduct(app, OWNER, productInput({ id: product.id, variants: [variant({ id, sku: "RACE-1", stock: 12, stockWas: 7 })] }))).ok).toBe(true);
    expect(await stockOf(db, id)).toBe(12);
  });
  it("copies a product as an unverified draft with no stock", async () => {
    const source = await addProduct(app, { nameBn: "মূল পণ্য", ingredientsBn: "দানা", ingredientsVerified: true, variants: [variant({ stock: 9 })] });
    const copy = (await products.getProductForEdit(app, (await products.duplicateProduct(app, OWNER, source.id))!))!;
    expect(copy.product).toMatchObject({ status: "draft", ingredients_verified: 0, name_bn: "মূল পণ্য (কপি)" });
    expect(copy.variants[0]!.stock_qty).toBe(0);
  });
  it("publishes many at once but skips the ones without a price", async () => {
    const good = await addProduct(app, { status: "draft" });
    const free = await addProduct(app, { status: "draft", variants: [variant({ price: 0 })] });
    expect(await products.bulkProducts(app, OWNER, [good.id, free.id], "publish")).toEqual({ changed: 1, skipped: 1 });
  });
});

describe("stock changes", () => {
  it("writes a history line for every change and never goes below zero", async () => {
    const id = (await addProduct(app, { variants: [variant({ stock: 5 })] })).variants[0]!.id;
    expect(await adjustStock(app, OWNER, { variantId: id, mode: "add", amount: 20, reason: "restock", note: "নতুন চালান" })).toEqual({ ok: true, balance: 25 });
    expect(await adjustStock(app, OWNER, { variantId: id, mode: "remove", amount: 30, reason: "damage", note: "" })).toEqual({ ok: false, reason: "too_low" });
    expect(await adjustStock(app, OWNER, { variantId: id, mode: "set", amount: 18, reason: "correction", note: "গোনা হয়েছে" })).toEqual({ ok: true, balance: 18 });
    expect(await adjustStock(app, OWNER, { variantId: id, mode: "set", amount: 18, reason: "correction", note: "" })).toEqual({ ok: false, reason: "no_change" });
    const rows = await db.all<{ delta: number; balance_after: number }>("SELECT delta, balance_after FROM inventory_movements WHERE variant_id = ? ORDER BY id", id);
    expect(rows).toEqual([{ delta: 5, balance_after: 5 }, { delta: 20, balance_after: 25 }, { delta: -7, balance_after: 18 }]);
    expect(rows.reduce((sum, row) => sum + row.delta, 0)).toBe(await stockOf(db, id));
  });
});

describe("cart quote", () => {
  it("explains every difference between the cart and the shop", async () => {
    const make = async (values: Parameters<typeof variant>[0], status: "published" | "draft" = "published") => (await addProduct(app, { status, variants: [variant(values)] })).variants[0]!.id;
    const [fine, dearer, few, none, gone] = [await make({}), await make({ price: 260 }), await make({ stock: 2 }), await make({ stock: 0 }), await make({}, "draft")];
    const cart = [fine, dearer, few, none, gone, 999_999].map((variantId) => ({ variantId, qty: 3, seenPrice: 200 }));
    const quote = await quoteCart(db, cart, 20);
    expect(quote.lines.map((line) => line.issue)).toEqual([null, "price_changed", "reduced", "out_of_stock", "unavailable"]);
    expect(quote.subtotal).toBe(3 * 200 + 3 * 260 + 2 * 200);
    expect((await quoteCart(db, [{ variantId: fine, qty: 9, seenPrice: 200 }], 4)).lines[0]).toMatchObject({ qty: 4, issue: "reduced" });
  });
});

describe("groups", () => {
  it("can be reordered and deleted without losing products", async () => {
    const before = (await listAllTaxonomy(app, "topics")).map((row) => row.id);
    await moveRow(app, "topics", before[1]!, "up");
    expect((await listAllTaxonomy(app, "topics")).map((row) => row.id).slice(0, 2)).toEqual([before[1], before[0]]);
    await moveRow(app, "topics", before[1]!, "up");
    const category = await idOf("categories", "nesting-materials");
    const product = await addProduct(app, { nameBn: "নারকেলের ছোবড়া", categoryId: category });
    await deleteTaxonomy(app, OWNER, "categories", category);
    expect((await products.getProductForEdit(app, product.id))!.product.category_id).toBeNull();
  });
});

describe("CSV import", () => {
  const csv = (rows: string[]) => ["product_code,name_bn,name_en,category,size_bn,sku,price,sale_price,stock,species", ...rows].join("\n");
  it("previews without changing anything, then creates drafts grouped by product", async () => {
    const file = csv(["mix1,ক্যানারি মিক্স,Canary mix,budgerigar-food,২৫০ গ্রাম,IMP-1,১২০,,৫,budgerigar", "mix1,ক্যানারি মিক্স,Canary mix,budgerigar-food,৫০০ গ্রাম,IMP-2,220,200,3,budgerigar;লাভবার্ড"]);
    const before = await db.count("SELECT COUNT(*) AS n FROM products");
    const plan = await planImport(app, file);
    expect(plan.problems).toEqual([]);
    expect(plan.products).toHaveLength(1);
    expect(plan.products[0]!.variants.map((item) => [item.price, item.salePrice, item.stock])).toEqual([[120, null, 5], [220, 200, 3]]);
    expect(await db.count("SELECT COUNT(*) AS n FROM products")).toBe(before);
    expect(await applyImport(app, OWNER, file)).toMatchObject({ created: 1, updated: 0, problems: [] });
    expect(await db.first("SELECT status, species_verified FROM products WHERE name_en = 'Canary mix'")).toEqual({ status: "draft", species_verified: 0 });
  });
  it("reports each bad row and then changes nothing at all", async () => {
    const file = csv([",নামহীন দাম,,,,X-1,abc,,,", ",ভুল ছাড়,,,,X-2,100,150,,", ",ভুল গ্রুপ,,নেই,,X-3,100,,,", ",ভুল পাখি,,,,X-4,100,,,ডাইনোসর", ",এক,,,,X-5,10,,,", ",দুই,,,,X-5,10,,,"]);
    const result = await applyImport(app, OWNER, file);
    expect(result.created).toBe(0);
    expect(result.problems.map((item) => item.row)).toEqual([2, 3, 4, 5, 7]);
    expect((await planImport(app, "a,b\n1,2")).problems).toHaveLength(2);
  });
  it("splits a big file into parts that can be sent twice without adding anything double", async () => {
    const rows = Array.from({ length: 30 }, (_, index) => `,ভাগের পণ্য ${Math.floor(index / 2)},,,সাইজ ${index % 2},,${100 + index},,${index},`);
    const file = csv(rows);
    const parts = importParts(file, await planImport(app, file));
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) expect(await applyImport(app, OWNER, part)).toMatchObject({ problems: [] });
    // The connection dropped after the first part was saved, so the browser sends it again.
    expect(await applyImport(app, OWNER, parts[0]!)).toMatchObject({ created: 0, updated: 0, problems: [] });
    expect(await db.count("SELECT COUNT(*) AS n FROM products WHERE name_bn LIKE 'ভাগের পণ্য%'")).toBe(15);
    expect(await db.count("SELECT COUNT(*) AS n FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.name_bn LIKE 'ভাগের পণ্য%'")).toBe(30);
  });
  it("trusts bird names and ingredients only where the owner wrote yes", async () => {
    const head = "name_bn,price,stock,species,ingredients_bn,checked";
    await applyImport(app, OWNER, `${head}\nদেখা পণ্য,50,1,budgerigar,চিনা,yes\nঅদেখা পণ্য,50,1,budgerigar,চিনা,`);
    expect(await db.all("SELECT species_verified, ingredients_verified, usage_verified FROM products WHERE name_bn IN ('দেখা পণ্য', 'অদেখা পণ্য') ORDER BY id")).toEqual([{ species_verified: 1, ingredients_verified: 1, usage_verified: 0 }, { species_verified: 0, ingredients_verified: 0, usage_verified: 0 }]);
    expect((await planImport(app, `${head}\nক,50,1,,,হয়তো\nখ,0,1,,,`)).problems.map((item) => item.row)).toEqual([2, 3]);
    const { id } = (await db.first<{ id: number }>("SELECT id FROM products WHERE name_bn = 'অদেখা পণ্য'"))!;
    expect(await products.bulkProducts(app, OWNER, [id], "confirm_birds")).toEqual({ changed: 1, skipped: 0 });
    expect(await db.first("SELECT species_verified, ingredients_verified FROM products WHERE id = ?", id)).toEqual({ species_verified: 1, ingredients_verified: 0 });
  });
  it("round-trips: export, change a price in the sheet, upload again", async () => {
    const exported = await exportProducts(app);
    expect((await planImport(app, exported)).updates).toEqual([]);
    const plan = await planImport(app, exported.replace("IMP-1,120,,5", "IMP-1,135,130,8"));
    expect(plan.updates).toMatchObject([{ sku: "IMP-1", price: 135, salePrice: 130, stock: 8, was: { price: 120, stock: 5 } }]);
    await applyImport(app, OWNER, exported.replace("IMP-1,120,,5", "IMP-1,135,130,8"));
    expect(await db.first("SELECT price, sale_price, stock_qty FROM product_variants WHERE sku = 'IMP-1'")).toEqual({ price: 135, sale_price: 130, stock_qty: 8 });
  });
});
