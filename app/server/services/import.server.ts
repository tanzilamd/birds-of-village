import { csvRecords, toCsv } from "~/core/csv";
import { toLatinDigits } from "~/core/digits";
import { IMPORT_COLUMNS } from "~/core/import-columns";
import { cleanLine, cleanText } from "~/core/text";
import type { AdminUser, App } from "../context.server";
import { audit } from "./audit.server";
import { adjustStock } from "./inventory.server";
import { newSku, saveProduct } from "./products.server";

const MAX_ROWS = 500;
const MAX_CHARS = 1_000_000;
const YES = ["yes", "y", "1", "true", "হ্যাঁ", "হ্যা"];
const NO = ["no", "n", "0", "false", "না"];

interface PlannedVariant {
  row: number;
  labelBn: string;
  labelEn: string;
  sku: string;
  price: number;
  salePrice: number | null;
  stock: number;
  lowStock: number;
}

export interface PlannedProduct {
  nameBn: string;
  nameEn: string;
  categoryId: number | null;
  categoryName: string;
  speciesIds: number[];
  summaryBn: string;
  descriptionBn: string;
  ingredientsBn: string;
  usageBn: string;
  /** The owner wrote "yes" in the "checked" column: birds, ingredients and usage may be shown. */
  checked: boolean;
  variants: PlannedVariant[];
}

export interface PlannedUpdate {
  row: number;
  variantId: number;
  name: string;
  sku: string;
  price: number;
  salePrice: number | null;
  /** null when the stock cell was left empty, which means "do not touch". */
  stock: number | null;
  was: { price: number; salePrice: number | null; stock: number };
}

export interface ImportPlan {
  products: PlannedProduct[];
  updates: PlannedUpdate[];
  unchanged: number;
  problems: Array<{ row: number; message: string }>;
}

/** Works out exactly what an upload would do without changing anything. The same plan is then applied. */
export async function planImport(app: App, csv: string): Promise<ImportPlan> {
  const plan: ImportPlan = { products: [], updates: [], unchanged: 0, problems: [] };
  if (csv.length > MAX_CHARS) {
    plan.problems.push({ row: 0, message: "ফাইলটি খুব বড়। ১ MB-এর ছোট ফাইল দিন" });
    return plan;
  }
  const { headers, records } = csvRecords(csv);
  for (const needed of ["name_bn", "price"]) if (!headers.includes(needed)) plan.problems.push({ row: 1, message: `"${needed}" কলামটি নেই। নমুনা ফাইলের কলামের নাম ব্যবহার করুন` });
  if (plan.problems.length) return plan;
  if (records.length > MAX_ROWS) {
    plan.problems.push({ row: 0, message: `একবারে সর্বোচ্চ ${MAX_ROWS}টি সারি দেওয়া যাবে` });
    return plan;
  }

  const [categories, species, variants] = await Promise.all([
    app.db.all<{ id: number; slug: string; name_bn: string; name_en: string }>("SELECT id, slug, name_bn, name_en FROM categories"),
    app.db.all<{ id: number; slug: string; name_bn: string; name_en: string }>("SELECT id, slug, name_bn, name_en FROM species"),
    app.db.all<{ id: number; sku: string; price: number; sale_price: number | null; stock_qty: number; name: string }>(
      "SELECT v.id, v.sku, v.price, v.sale_price, v.stock_qty, TRIM(p.name_bn || ' ' || v.label_bn) AS name FROM product_variants v JOIN products p ON p.id = v.product_id",
    ),
  ]);
  const same = (a: string, b: string) => cleanLine(a).toLowerCase() === cleanLine(b).toLowerCase();
  const match = <T extends { slug: string; name_bn: string; name_en: string }>(list: T[], text: string) => list.find((item) => [item.slug, item.name_bn, item.name_en].some((name) => name && same(name, text)));
  const bySku = new Map(variants.map((variant) => [variant.sku.toLowerCase(), variant]));
  const seenSku = new Set<string>();
  const groups = new Map<string, PlannedProduct>();

  records.forEach(({ row, values: record }) => {
    const problem = (message: string) => plan.problems.push({ row, message });
    const get = (name: (typeof IMPORT_COLUMNS)[number]) => cleanLine(record[name] ?? "");
    const number = (name: "price" | "sale_price" | "stock" | "low_stock", label: string): number | null | undefined => {
      const text = toLatinDigits(get(name)).replace(/[,৳\s]/g, "");
      if (text === "") return null;
      if (/^\d{1,8}$/.test(text)) return Number(text);
      problem(`${label} পূর্ণ সংখ্যায় দিন (এখন আছে "${get(name)}")`);
      return undefined;
    };
    const nameBn = get("name_bn");
    const sku = get("sku").slice(0, 40);
    const price = number("price", "দাম");
    const salePrice = number("sale_price", "ছাড়ের দাম");
    const stock = number("stock", "স্টক");
    const lowStock = number("low_stock", "সতর্কতার সীমা");
    if (price === undefined || salePrice === undefined || stock === undefined || lowStock === undefined) return;
    if (price === null) return problem("দাম দেওয়া হয়নি");
    if (salePrice !== null && salePrice >= price) return problem("ছাড়ের দাম আসল দামের চেয়ে কম হতে হবে");
    const existing = sku ? bySku.get(sku.toLowerCase()) : undefined;
    // An unfinished draft may already have price 0. Nothing may become free through a file.
    if (price === 0 && existing?.price !== 0) return problem("দাম ০ হতে পারে না");
    if (sku) {
      if (seenSku.has(sku.toLowerCase())) return problem(`SKU "${sku}" এই ফাইলে দুইবার আছে`);
      seenSku.add(sku.toLowerCase());
      if (existing) {
        const changed = existing.price !== price || existing.sale_price !== salePrice || (stock !== null && existing.stock_qty !== stock);
        if (changed) plan.updates.push({ row, variantId: existing.id, name: existing.name, sku: existing.sku, price, salePrice, stock, was: { price: existing.price, salePrice: existing.sale_price, stock: existing.stock_qty } });
        else plan.unchanged += 1;
        return;
      }
    }
    if (!nameBn) return problem("পণ্যের নাম (name_bn) দেওয়া হয়নি");

    const categoryText = get("category");
    const category = categoryText ? match(categories, categoryText) : undefined;
    if (categoryText && !category) return problem(`"${categoryText}" নামে কোনো ক্যাটাগরি নেই`);
    const speciesIds: number[] = [];
    for (const name of get("species").split(/[;|]/).map((part) => part.trim()).filter(Boolean)) {
      const bird = match(species, name);
      if (!bird) return problem(`"${name}" নামে কোনো পাখি তালিকায় নেই`);
      speciesIds.push(bird.id);
    }
    const checkedText = get("checked").toLowerCase();
    if (checkedText && !YES.includes(checkedText) && !NO.includes(checkedText)) return problem(`checked ঘরে yes অথবা no লিখুন (এখন আছে "${get("checked")}")`);
    const key = (get("product_code") || nameBn).toLowerCase();
    const product = groups.get(key) ?? {
      nameBn, nameEn: get("name_en"), categoryId: category?.id ?? null, categoryName: category?.name_bn ?? "", speciesIds, summaryBn: get("summary_bn"),
      descriptionBn: cleanText(record.description_bn ?? ""), ingredientsBn: cleanText(record.ingredients_bn ?? ""), usageBn: cleanText(record.usage_bn ?? ""),
      checked: YES.includes(checkedText), variants: [],
    };
    product.variants.push({ row, labelBn: get("size_bn"), labelEn: get("size_en"), sku: sku || newSku(), price, salePrice, stock: stock ?? 0, lowStock: lowStock ?? 5 });
    groups.set(key, product);
  });
  plan.products = [...groups.values()];
  return plan;
}

/** Rows for one request. Small enough for the free plan's time and query limits. */
const PART_SIZE = 12;

/**
 * Splits a checked file into small files that are applied one after another. Every new row gets its SKU
 * here, before anything is saved. If the connection drops and a part is sent twice, the second time its
 * SKUs already exist, so nothing is added double.
 */
export function importParts(csv: string, plan: ImportPlan): string[] {
  const byRow = new Map(csvRecords(csv).records.map((record) => [record.row, record.values]));
  const line = (row: number, sku: string) => IMPORT_COLUMNS.map((column) => (column === "sku" ? sku : (byRow.get(row)?.[column] ?? "")));
  // Sizes of one product stay together. A product with very many sizes simply makes a longer part.
  const groups = [...plan.products.map((product) => product.variants.map((variant) => line(variant.row, variant.sku))), ...plan.updates.map((update) => [line(update.row, update.sku)])];
  const parts: string[][][] = [];
  for (const group of groups) {
    const last = parts.at(-1);
    if (last && last.length + group.length <= PART_SIZE) last.push(...group);
    else parts.push([...group]);
  }
  return parts.map((rows) => toCsv([...IMPORT_COLUMNS], rows));
}

/** New products always arrive as drafts. Facts count as verified only where the owner wrote "yes". */
export async function applyImport(app: App, actor: AdminUser, csv: string): Promise<{ created: number; updated: number; problems: ImportPlan["problems"] }> {
  const plan = await planImport(app, csv);
  let created = 0;
  let updated = 0;
  if (plan.problems.length) return { created, updated, problems: plan.problems };
  for (const product of plan.products) {
    const result = await saveProduct(app, actor, {
      id: null, slug: "", nameBn: product.nameBn, nameEn: product.nameEn, summaryBn: product.summaryBn, summaryEn: "", descriptionBn: product.descriptionBn, descriptionEn: "", categoryId: product.categoryId,
      status: "draft", isFeatured: false, ingredientsBn: product.ingredientsBn, ingredientsEn: "", ingredientsVerified: product.checked && Boolean(product.ingredientsBn), usageBn: product.usageBn, usageEn: "", usageVerified: product.checked && Boolean(product.usageBn),
      speciesVerified: product.checked && product.speciesIds.length > 0,
      seoTitle: "", seoDescription: "", speciesIds: product.speciesIds, mediaIds: [], relatedIds: [], videoIds: [], articleIds: [],
      variants: product.variants.map((variant) => ({ id: null, sku: variant.sku, labelBn: variant.labelBn, labelEn: variant.labelEn, price: variant.price, salePrice: variant.salePrice, stock: variant.stock, stockWas: null, lowStockThreshold: variant.lowStock, isActive: true })),
    });
    if (result.ok) created += 1;
    else plan.problems.push({ row: product.variants[0]?.row ?? 0, message: `${product.nameBn}: ${result.message}` });
  }
  for (const update of plan.updates) {
    await app.db.run("UPDATE product_variants SET price = ?, sale_price = ? WHERE id = ?", update.price, update.salePrice, update.variantId);
    if (update.stock !== null && update.stock !== update.was.stock) await adjustStock(app, actor, { variantId: update.variantId, mode: "set", amount: update.stock, reason: "correction", note: "CSV আপলোড" });
    updated += 1;
  }
  await audit(app, actor, { action: "product.imported", entityType: "product", summary: `${created}টি নতুন, ${updated}টি হালনাগাদ` });
  return { created, updated, problems: plan.problems };
}

/** Same columns as the import, so the owner can export, change prices in a spreadsheet and upload again. */
export async function exportProducts(app: App): Promise<string> {
  const rows = await app.db.all<Record<string, string | number | null>>(
    `SELECT p.slug AS product_code, p.name_bn, p.name_en, COALESCE(c.slug, '') AS category, v.label_bn AS size_bn, v.label_en AS size_en, v.sku, v.price, v.sale_price, v.stock_qty AS stock, v.low_stock_threshold AS low_stock,
            COALESCE((SELECT GROUP_CONCAT(s.slug, ';') FROM product_species ps JOIN species s ON s.id = ps.species_id WHERE ps.product_id = p.id), '') AS species, p.summary_bn, p.description_bn, p.ingredients_bn, p.usage_bn,
            CASE WHEN p.species_verified = 1 AND (p.ingredients_bn = '' OR p.ingredients_verified = 1) AND (p.usage_bn = '' OR p.usage_verified = 1) THEN 'yes' ELSE 'no' END AS checked
     FROM product_variants v JOIN products p ON p.id = v.product_id LEFT JOIN categories c ON c.id = p.category_id WHERE v.is_active = 1 AND p.status <> 'archived' ORDER BY p.name_bn, v.sort_order LIMIT 5000`,
  );
  return toCsv([...IMPORT_COLUMNS], rows.map((row) => IMPORT_COLUMNS.map((column) => row[column])));
}
