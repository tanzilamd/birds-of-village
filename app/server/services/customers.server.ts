import { toLatinDigits } from "~/core/digits";
import type { AdminUser, App } from "../context.server";
import type { SqlValue } from "../db.server";
import { auditStatement } from "./audit.server";
import type { OrderListRow } from "./orders.server";

export interface CustomerRow {
  id: number;
  phone: string;
  name: string;
  district: string;
  address: string;
  notes: string;
  created_at: number;
  orders: number;
  delivered: number;
  failed: number;
  spent: number;
  last_order_at: number | null;
}

/** "failed" counts cancelled and returned parcels, which is what the owner checks before sending COD. */
const STATS = `COUNT(o.id) AS orders, COALESCE(SUM(o.status = 'delivered'), 0) AS delivered, COALESCE(SUM(o.status IN ('cancelled', 'returned')), 0) AS failed,
  COALESCE(SUM(CASE WHEN o.status = 'delivered' THEN o.total ELSE 0 END), 0) AS spent, MAX(o.created_at) AS last_order_at`;

export type CustomerSort = "recent" | "orders" | "spent";

export async function listCustomers(app: App, options: { query: string; district: string; sort: CustomerSort; page: number; pageSize: number }): Promise<{ rows: CustomerRow[]; total: number }> {
  const where: string[] = [];
  const params: SqlValue[] = [];
  const query = toLatinDigits(options.query).normalize("NFC").trim().toLowerCase();
  if (query) {
    where.push("(INSTR(LOWER(c.name), ?) > 0 OR INSTR(c.phone, ?) > 0)");
    params.push(query, query.replace(/[\s-]/g, "").replace(/^\+?880/, "0"));
  }
  if (options.district) {
    where.push("c.district = ?");
    params.push(options.district);
  }
  const filter = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const order = { recent: "last_order_at DESC", orders: "orders DESC, last_order_at DESC", spent: "spent DESC" }[options.sort];
  const [rows, totals] = await app.db.readAll<[CustomerRow[], Array<{ n: number }>]>([
    app.db.stmt(`SELECT c.*, ${STATS} FROM customers c LEFT JOIN orders o ON o.customer_id = c.id ${filter} GROUP BY c.id ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, options.pageSize, (options.page - 1) * options.pageSize),
    app.db.stmt(`SELECT COUNT(*) AS n FROM customers c ${filter}`, ...params),
  ]);
  return { rows, total: totals[0]?.n ?? 0 };
}

export async function getCustomer(app: App, id: number): Promise<{ customer: CustomerRow; orders: OrderListRow[] } | null> {
  const [customers, orders] = await app.db.readAll<[CustomerRow[], OrderListRow[]]>([
    app.db.stmt(`SELECT c.*, ${STATS} FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE c.id = ? GROUP BY c.id`, id),
    app.db.stmt(
      `SELECT o.id, o.order_no, o.status, o.payment_status, COALESCE(m.name_bn, o.payment_method) AS payment_name, o.customer_name, o.customer_phone, o.district, o.total, o.created_at,
              (SELECT SUM(qty) FROM order_items i WHERE i.order_id = o.id) AS item_count,
              (SELECT TRIM(i.product_name || ' ' || i.variant_label) FROM order_items i WHERE i.order_id = o.id ORDER BY i.id LIMIT 1) AS first_item
       FROM orders o LEFT JOIN payment_methods m ON m.code = o.payment_method WHERE o.customer_id = ? ORDER BY o.created_at DESC LIMIT 100`,
      id,
    ),
  ]);
  return customers[0] ? { customer: customers[0], orders } : null;
}

export async function customerStats(app: App, customerId: number | null): Promise<Pick<CustomerRow, "orders" | "delivered" | "failed" | "notes"> | null> {
  if (!customerId) return null;
  return app.db.first(`SELECT c.notes, ${STATS} FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE c.id = ? GROUP BY c.id`, customerId);
}

export async function saveCustomer(app: App, actor: AdminUser, input: { id: number; name: string; notes: string }): Promise<void> {
  await app.db.batch([
    app.db.stmt("UPDATE customers SET name = ?, notes = ?, updated_at = ? WHERE id = ?", input.name, input.notes, app.now, input.id),
    auditStatement(app, actor, { action: "customer.saved", entityType: "customer", entityId: input.id }),
  ]);
}

/**
 * Removes a person's details but keeps the money figures. Refused while an order is still on its way,
 * because the courier would lose the address.
 */
export async function forgetCustomer(app: App, actor: AdminUser, id: number): Promise<"ok" | "open_orders"> {
  const open = await app.db.count("SELECT COUNT(*) AS n FROM orders WHERE customer_id = ? AND status NOT IN ('delivered', 'cancelled', 'returned')", id);
  if (open) return "open_orders";
  await app.db.batch([
    app.db.stmt("UPDATE reviews SET customer_name = 'কাস্টমার' WHERE order_id IN (SELECT id FROM orders WHERE customer_id = ?)", id),
    app.db.stmt("UPDATE order_payments SET sender_number = '' WHERE order_id IN (SELECT id FROM orders WHERE customer_id = ?)", id),
    app.db.stmt("DELETE FROM order_access WHERE order_id IN (SELECT id FROM orders WHERE customer_id = ?)", id),
    app.db.stmt("UPDATE orders SET customer_name = 'তথ্য মুছে ফেলা হয়েছে', customer_phone = '', address = '', area = '', note = '', customer_id = NULL WHERE customer_id = ?", id),
    app.db.stmt("DELETE FROM customers WHERE id = ?", id),
    auditStatement(app, actor, { action: "customer.forgotten", entityType: "customer", entityId: id }),
  ]);
  return "ok";
}
