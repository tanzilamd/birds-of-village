import type { AdminUser, App } from "../context.server";
import { constraintFailed, type SqlValue } from "../db.server";
import { auditStatement } from "./audit.server";
import { addSearch } from "./search.server";

export const ADJUST_REASONS = ["restock", "damage", "correction"] as const;
export type AdjustReason = (typeof ADJUST_REASONS)[number];

export const MOVEMENT_LABEL: Record<string, string> = {
  initial: "শুরুর স্টক", restock: "নতুন মাল এসেছে", sale: "বিক্রি", cancel_restore: "বাতিল অর্ডার থেকে ফেরত",
  return_restore: "ফেরত পার্সেল থেকে", damage: "নষ্ট বা হারানো", correction: "গণনা করে সংশোধন", import: "CSV থেকে",
};

export interface Adjustment {
  variantId: number;
  /** "add" and "remove" change the stock by an amount. "set" is for a physical count. */
  mode: "add" | "remove" | "set";
  amount: number;
  reason: AdjustReason;
  note: string;
}

export type AdjustResult = { ok: true; balance: number } | { ok: false; reason: "missing" | "too_low" | "no_change" | "conflict" };

export async function adjustStock(app: App, actor: AdminUser, input: Adjustment): Promise<AdjustResult> {
  const { db, now } = app;
  const row = await db.first<{ stock_qty: number; sku: string; name: string }>(
    "SELECT v.stock_qty, v.sku, TRIM(p.name_bn || ' ' || v.label_bn) AS name FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = ?",
    input.variantId,
  );
  if (!row) return { ok: false, reason: "missing" };
  const delta = input.mode === "add" ? input.amount : input.mode === "remove" ? -input.amount : input.amount - row.stock_qty;
  if (delta === 0) return { ok: false, reason: "no_change" };
  if (row.stock_qty + delta < 0) return { ok: false, reason: "too_low" };
  try {
    await db.batch([
      // A physical count is only right for the number that was on screen. If an order changed the stock
      // meanwhile, the NULL balance fails the NOT NULL rule and the owner is asked to look again.
      db.stmt(
        `INSERT INTO inventory_movements (variant_id, delta, balance_after, reason, note, admin_user_id, created_at)
         VALUES (?, ?, (SELECT stock_qty + ? FROM product_variants WHERE id = ? AND (? <> 'set' OR stock_qty = ?)), ?, ?, ?, ?)`,
        input.variantId, delta, delta, input.variantId, input.mode, row.stock_qty, input.reason, input.note, actor.id, now,
      ),
      db.stmt("UPDATE product_variants SET stock_qty = stock_qty + ? WHERE id = ?", delta, input.variantId),
      auditStatement(app, actor, { action: "stock.adjusted", entityType: "variant", entityId: input.variantId, summary: `${row.name} (${row.sku}): ${delta > 0 ? "+" : ""}${delta} ${input.note}` }),
    ]);
  } catch (error) {
    if (constraintFailed(error, "inventory_movements.balance_after")) return { ok: false, reason: "conflict" };
    if (constraintFailed(error, "stock_not_negative")) return { ok: false, reason: "too_low" };
    throw error;
  }
  const balance = await db.first<{ stock_qty: number }>("SELECT stock_qty FROM product_variants WHERE id = ?", input.variantId);
  return { ok: true, balance: balance?.stock_qty ?? row.stock_qty + delta };
}

export interface StockRow {
  variant_id: number;
  product_id: number;
  name_bn: string;
  label_bn: string;
  sku: string;
  stock_qty: number;
  low_stock_threshold: number;
  status: string;
  sold_30d: number;
}

export type StockFilter = "all" | "low" | "out";

export async function listStock(app: App, filter: StockFilter, query: string, page: number, pageSize: number): Promise<{ rows: StockRow[]; total: number; low: number; out: number }> {
  const where = ["v.is_active = 1", "p.status <> 'archived'"];
  const params: SqlValue[] = [];
  if (filter === "low") where.push("v.stock_qty <= v.low_stock_threshold");
  if (filter === "out") where.push("v.stock_qty = 0");
  addSearch(where, params, "p.search_text", query);
  const from = `FROM product_variants v JOIN products p ON p.id = v.product_id WHERE ${where.join(" AND ")}`;
  const since = app.now - 30 * 86_400_000;
  const [rows, totals, alerts] = await app.db.readAll<[StockRow[], Array<{ n: number }>, Array<{ low: number; out: number }>]>([
    app.db.stmt(
      `SELECT v.id AS variant_id, p.id AS product_id, p.name_bn, v.label_bn, v.sku, v.stock_qty, v.low_stock_threshold, p.status,
              (SELECT COALESCE(-SUM(m.delta), 0) FROM inventory_movements m WHERE m.variant_id = v.id AND m.reason IN ('sale', 'cancel_restore', 'return_restore') AND m.created_at > ?) AS sold_30d
       ${from} ORDER BY (v.stock_qty <= v.low_stock_threshold) DESC, v.stock_qty, p.name_bn, v.sort_order LIMIT ? OFFSET ?`,
      since, ...params, pageSize, (page - 1) * pageSize,
    ),
    app.db.stmt(`SELECT COUNT(*) AS n ${from}`, ...params),
    app.db.stmt(
      `SELECT COALESCE(SUM(v.stock_qty <= v.low_stock_threshold AND v.stock_qty > 0), 0) AS low, COALESCE(SUM(v.stock_qty = 0), 0) AS out
       FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.is_active = 1 AND p.status = 'published'`,
    ),
  ]);
  return { rows, total: totals[0]?.n ?? 0, low: alerts[0]?.low ?? 0, out: alerts[0]?.out ?? 0 };
}

export interface MovementRow {
  id: number;
  variant_id: number;
  product_id: number;
  name: string;
  sku: string;
  delta: number;
  balance_after: number;
  reason: string;
  note: string;
  order_no: string | null;
  admin_name: string | null;
  created_at: number;
}

export async function listMovements(app: App, only: { variantId?: number | null; productId?: number | null }, page: number, pageSize: number): Promise<{ rows: MovementRow[]; total: number }> {
  const where = only.variantId ? "WHERE m.variant_id = ?" : only.productId ? "WHERE m.variant_id IN (SELECT id FROM product_variants WHERE product_id = ?)" : "";
  const params: SqlValue[] = where ? [only.variantId || only.productId] : [];
  const [rows, totals] = await app.db.readAll<[MovementRow[], Array<{ n: number }>]>([
    app.db.stmt(
      `SELECT m.id, m.variant_id, p.id AS product_id, TRIM(p.name_bn || ' ' || v.label_bn) AS name, v.sku, m.delta, m.balance_after, m.reason, m.note, o.order_no, u.name AS admin_name, m.created_at
       FROM inventory_movements m JOIN product_variants v ON v.id = m.variant_id JOIN products p ON p.id = v.product_id
       LEFT JOIN orders o ON o.id = m.order_id LEFT JOIN admin_users u ON u.id = m.admin_user_id ${where} ORDER BY m.id DESC LIMIT ? OFFSET ?`,
      ...params, pageSize, (page - 1) * pageSize,
    ),
    app.db.stmt(`SELECT COUNT(*) AS n FROM inventory_movements m ${where}`, ...params),
  ]);
  return { rows, total: totals[0]?.n ?? 0 };
}
