import { MAX_CART_LINES, type CartLine } from "~/core/cart";
import type { MediaRef } from "~/core/media";
import type { Db } from "../db.server";
import { placeholders } from "../db.server";
import { mediaJson, parseMedia } from "../media-ref.server";

export type LineIssue = "unavailable" | "out_of_stock" | "reduced" | "price_changed";

export interface QuoteLine {
  variantId: number;
  productId: number;
  slug: string;
  nameBn: string;
  nameEn: string;
  labelBn: string;
  labelEn: string;
  sku: string;
  image: MediaRef | null;
  art: string;
  unitPrice: number;
  regularPrice: number;
  seenPrice: number;
  /** Quantity that can really be ordered now. 0 when the line cannot be bought. */
  qty: number;
  wantedQty: number;
  available: number;
  lineTotal: number;
  issue: LineIssue | null;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  count: number;
}

interface VariantRow {
  id: number;
  product_id: number;
  slug: string;
  name_bn: string;
  name_en: string;
  label_bn: string;
  label_en: string;
  sku: string;
  price: number;
  sale_price: number | null;
  stock_qty: number;
  sellable: number;
  art: string | null;
  image: string | null;
}

/**
 * Prices and stock always come from the database. The browser only says which variant and how many.
 * Lines keep their place with an explanation when something changed, so nothing disappears silently.
 */
export async function quoteCart(db: Db, cart: CartLine[], maxQty: number): Promise<Quote> {
  const wanted = cart.slice(0, MAX_CART_LINES);
  if (!wanted.length) return { lines: [], subtotal: 0, count: 0 };
  const rows = await db.all<VariantRow>(
    `SELECT v.id, v.product_id, p.slug, p.name_bn, p.name_en, v.label_bn, v.label_en, v.sku, v.price, v.sale_price, v.stock_qty,
            (v.is_active = 1 AND p.status = 'published') AS sellable, c.art,
            (SELECT ${mediaJson("m")} FROM product_images i JOIN media m ON m.id = i.media_id WHERE i.product_id = p.id ORDER BY i.sort_order LIMIT 1) AS image
     FROM product_variants v JOIN products p ON p.id = v.product_id LEFT JOIN categories c ON c.id = p.category_id
     WHERE v.id IN (${placeholders(wanted)})`,
    ...wanted.map((line) => line.variantId),
  );
  const byId = new Map(rows.map((row) => [row.id, row]));
  const lines: QuoteLine[] = [];
  for (const line of wanted) {
    const row = byId.get(line.variantId);
    if (!row) continue;
    const unitPrice = row.sale_price ?? row.price;
    const available = row.sellable ? row.stock_qty : 0;
    const qty = Math.min(line.qty, available, maxQty);
    const issue: LineIssue | null = !row.sellable ? "unavailable" : available === 0 ? "out_of_stock" : qty < line.qty ? "reduced" : unitPrice !== line.seenPrice ? "price_changed" : null;
    lines.push({
      variantId: row.id, productId: row.product_id, slug: row.slug, nameBn: row.name_bn, nameEn: row.name_en, labelBn: row.label_bn, labelEn: row.label_en,
      sku: row.sku, image: parseMedia(row.image), art: row.art ?? "seed", unitPrice, regularPrice: row.price, seenPrice: line.seenPrice,
      qty, wantedQty: line.qty, available, lineTotal: unitPrice * qty, issue,
    });
  }
  return { lines, subtotal: lines.reduce((sum, line) => sum + line.lineTotal, 0), count: lines.reduce((sum, line) => sum + line.qty, 0) };
}

/** The cart as it should be remembered after the customer has seen the quote. */
export const settledCart = (quote: Quote): CartLine[] =>
  quote.lines.filter((line) => line.qty > 0).map((line) => ({ variantId: line.variantId, qty: line.qty, seenPrice: line.unitPrice }));

export async function findVariantPrice(db: Db, variantId: number): Promise<{ price: number; stock: number } | null> {
  return db.first<{ price: number; stock: number }>(
    `SELECT COALESCE(v.sale_price, v.price) AS price, v.stock_qty AS stock FROM product_variants v JOIN products p ON p.id = v.product_id
     WHERE v.id = ? AND v.is_active = 1 AND p.status = 'published'`,
    variantId,
  );
}
