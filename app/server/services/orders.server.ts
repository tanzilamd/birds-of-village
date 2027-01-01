import type { D1PreparedStatement } from "@cloudflare/workers-types";
import type { CartLine } from "~/core/cart";
import { DAY_MS } from "~/core/dates";
import { findZone, zoneFee } from "~/core/delivery";
import { formatNumber, formatTaka, toLatinDigits } from "~/core/digits";
import { districtName, isDistrict } from "~/core/districts";
import type { Lang } from "~/core/lang";
import { canMove, type OrderStatus, type PaymentStatus, STATUS_LABEL } from "~/core/order-status";
import { formatPhone, maskPhone, normalizePhone } from "~/core/phone";
import type { AdminUser, App } from "../context.server";
import { randomString, randomToken, sha256 } from "../crypto.server";
import { chunk, constraintFailed, placeholders, type SqlValue } from "../db.server";
import { makeCookie, readCookie, secureName } from "../http.server";
import { auditStatement } from "./audit.server";
import { quoteCart } from "./cart.server";
import { deliverPending, notificationStatement } from "./notifications.server";
import { withinLimit } from "./rate-limit.server";
import { bumpContent, getSettings, listPaymentMethods, listZones } from "./settings.server";

// ---------------------------------------------------------------------------------
// Placing an order
// ---------------------------------------------------------------------------------

export interface OrderRequest {
  lines: CartLine[];
  customer: { name: string; phone: string; district: string; area: string; address: string; note: string };
  paymentMethod: string;
  payment: { sender: string; reference: string } | null;
  /** Made once per checkout page. Sending the same key again returns the same order. */
  idempotencyKey: string;
  locale: Lang;
  /** The total the customer saw. If the real total differs, the order stops and the page shows the new one. */
  expectedTotal: number | null;
  source: "web" | "admin";
  /** Used only when source is "admin". */
  adminTerms?: { actor: AdminUser; discount: number; deliveryFee: number | null };
  /** Lets this browser open the order afterwards. */
  accessTokenHash: string | null;
}

export type OrderProblem = "empty" | "closed" | "changed" | "min_order" | "no_delivery" | "bad_payment" | "reference_needed" | "reference_used" | "failed";
export type OrderResult = { ok: true; orderId: number; orderNo: string; repeated: boolean } | { ok: false; problem: OrderProblem };

const ACCESS_MS = 90 * DAY_MS;

/** Eight random digits: easy to read out on the phone, impossible to count upwards from. */
const newOrderNo = (): string => {
  const digits = randomString(8, "0123456789");
  return `BV-${digits.slice(0, 4)}-${digits.slice(4)}`;
};

export function normalizeOrderNo(input: string): string | null {
  const digits = toLatinDigits(input).replace(/\D/g, "");
  return digits.length === 8 ? `BV-${digits.slice(0, 4)}-${digits.slice(4)}` : null;
}

/** Transaction IDs are compared in one form so spaces or lower case cannot hide a reused one. */
export const normalizeReference = (input: string): string => toLatinDigits(input).replace(/[^0-9a-z]/gi, "").toUpperCase().slice(0, 40);

const findByKey = (app: App, key: string) => app.db.first<{ id: number; order_no: string }>("SELECT id, order_no FROM orders WHERE idempotency_key = ?", key);

export async function placeOrder(app: App, request: OrderRequest): Promise<OrderResult> {
  const { db, now } = app;
  const existing = await findByKey(app, request.idempotencyKey);
  if (existing) return { ok: true, orderId: existing.id, orderNo: existing.order_no, repeated: true };

  const isAdmin = request.source === "admin";
  const terms = isAdmin ? request.adminTerms : undefined;
  const [settings, zones, methods] = await Promise.all([getSettings(db), listZones(db), listPaymentMethods(db, { includeDisabled: isAdmin })]);
  if (!isAdmin && (!settings.checkout.isOpen || settings.maintenance.enabled)) return { ok: false, problem: "closed" };

  const quote = await quoteCart(db, request.lines, isAdmin ? 999 : settings.checkout.maxQtyPerItem);
  if (!quote.lines.length) return { ok: false, problem: "empty" };
  if (quote.lines.length !== request.lines.length || quote.lines.some((line) => line.qty !== line.wantedQty)) return { ok: false, problem: "changed" };
  if (!isAdmin && quote.subtotal < settings.checkout.minOrder) return { ok: false, problem: "min_order" };

  const zone = findZone(zones, request.customer.district);
  const fee = terms?.deliveryFee ?? zoneFee(zone, quote.subtotal);
  if (!isDistrict(request.customer.district) || fee === null) return { ok: false, problem: "no_delivery" };

  const method = methods.find((item) => item.code === request.paymentMethod);
  if (!method || method.kind === "gateway") return { ok: false, problem: "bad_payment" };
  const reference = method.kind === "manual" ? normalizeReference(request.payment?.reference ?? "") : "";
  if (!isAdmin && method.kind === "manual" && method.requires_reference && reference.length < 6) return { ok: false, problem: "reference_needed" };

  const discount = Math.min(terms?.discount ?? 0, quote.subtotal);
  const total = quote.subtotal - discount + fee;
  if (request.expectedTotal !== null && request.expectedTotal !== total) return { ok: false, problem: "changed" };

  const { customer } = request;
  const actor = terms?.actor ?? null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const orderNo = newOrderNo();
    const order = "(SELECT id FROM orders WHERE order_no = ?)";
    const statements: D1PreparedStatement[] = [
      db.stmt(
        `INSERT INTO customers (phone, name, district, address, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (phone) DO UPDATE SET name = excluded.name, district = excluded.district, address = excluded.address, updated_at = excluded.updated_at`,
        customer.phone, customer.name, customer.district, [customer.address, customer.area].filter(Boolean).join(", "), now, now,
      ),
      db.stmt(
        `INSERT INTO orders (order_no, idempotency_key, source, locale, payment_method, payment_status, customer_id, customer_name, customer_phone, district, area, address, note,
                             subtotal, discount, delivery_fee, total, delivery_zone_name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, (SELECT id FROM customers WHERE phone = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        orderNo, request.idempotencyKey, request.source, request.locale, method.code, reference ? "submitted" : "unpaid", customer.phone,
        customer.name, customer.phone, customer.district, customer.area, customer.address, customer.note, quote.subtotal, discount, fee, total, zone?.nameBn ?? "", now, now,
      ),
    ];
    for (const line of quote.lines) {
      statements.push(
        // The price is read again inside the transaction. If it changed, or the product was hidden, the
        // sub-query returns NULL, the NOT NULL rule fails and the whole order is undone.
        db.stmt(
          `INSERT INTO order_items (order_id, product_id, variant_id, product_name, variant_label, sku, unit_price, qty, line_total)
           VALUES (${order}, ?, ?, ?, ?, ?,
             (SELECT COALESCE(v.sale_price, v.price) FROM product_variants v JOIN products p ON p.id = v.product_id
              WHERE v.id = ? AND v.is_active = 1 AND p.status = 'published' AND COALESCE(v.sale_price, v.price) = ?), ?, ?)`,
          orderNo, line.productId, line.variantId, line.nameBn, line.labelBn, line.sku, line.variantId, line.unitPrice, line.qty, line.lineTotal,
        ),
        // The CHECK rule stock_not_negative fails here when someone else bought the last ones first.
        db.stmt("UPDATE product_variants SET stock_qty = stock_qty - ? WHERE id = ?", line.qty, line.variantId),
        db.stmt(
          `INSERT INTO inventory_movements (variant_id, delta, balance_after, reason, order_id, admin_user_id, created_at)
           SELECT v.id, ?, v.stock_qty, 'sale', ${order}, ?, ? FROM product_variants v WHERE v.id = ?`,
          -line.qty, orderNo, actor?.id ?? null, now, line.variantId,
        ),
        lowStockStatement(app, line.variantId, line.qty),
      );
    }
    statements.push(
      db.stmt(
        `INSERT INTO order_events (order_id, type, to_status, message, is_public, admin_user_id, actor_name, created_at) VALUES (${order}, 'status', 'new', ?, 1, ?, ?, ?)`,
        orderNo, isAdmin ? "দোকান থেকে অর্ডারটি যোগ করা হয়েছে" : "", actor?.id ?? null, actor?.name ?? "", now,
      ),
      notificationStatement(app, {
        type: "new_order",
        title: `নতুন অর্ডার ${orderNo}: ${formatTaka(total)}`,
        body: [
          `${formatNumber(quote.count)}টি পণ্য, ${districtName(customer.district)}, ${method.name_bn}`,
          settings.notifications.includeCustomerDetails ? `${customer.name}, ${formatPhone(customer.phone, "en")}` : `ফোন ${maskPhone(customer.phone)}`,
        ].join("\n"),
        link: `/admin/orders/${orderNo}`,
      }),
      bumpContent(db),
    );
    if (reference) {
      statements.push(
        db.stmt(
          `INSERT INTO order_payments (order_id, method, amount, sender_number, reference, created_at) VALUES (${order}, ?, ?, ?, ?, ?)`,
          orderNo, method.code, total, normalizePhone(request.payment?.sender ?? "") ?? "", reference, now,
        ),
      );
    }
    if (request.accessTokenHash) {
      statements.push(db.stmt(`INSERT INTO order_access (token_hash, order_id, expires_at) VALUES (?, ${order}, ?)`, request.accessTokenHash, orderNo, now + ACCESS_MS));
    }
    if (actor) statements.push(auditStatement(app, actor, { action: "order.created", entityType: "order", entityId: orderNo, summary: formatTaka(total) }));

    try {
      await db.batch(statements);
      const saved = await findByKey(app, request.idempotencyKey);
      if (!saved) return { ok: false, problem: "failed" };
      app.later(deliverPending(app));
      return { ok: true, orderId: saved.id, orderNo: saved.order_no, repeated: false };
    } catch (error) {
      if (constraintFailed(error, "orders.idempotency_key")) {
        const saved = await findByKey(app, request.idempotencyKey);
        if (saved) return { ok: true, orderId: saved.id, orderNo: saved.order_no, repeated: true };
      }
      if (constraintFailed(error, "orders.order_no")) continue;
      if (constraintFailed(error, "stock_not_negative") || constraintFailed(error, "order_items.unit_price")) return { ok: false, problem: "changed" };
      if (constraintFailed(error, "order_payments.reference")) return { ok: false, problem: "reference_used" };
      throw error;
    }
  }
  return { ok: false, problem: "failed" };
}

/** Writes an alert only at the moment stock crosses the warning level or reaches zero. */
function lowStockStatement(app: App, variantId: number, taken: number): D1PreparedStatement {
  return app.db.stmt(
    `INSERT INTO notifications (type, title, body, link, created_at)
     SELECT CASE WHEN v.stock_qty = 0 THEN 'out_of_stock' ELSE 'low_stock' END,
            CASE WHEN v.stock_qty = 0 THEN 'স্টক শেষ: ' ELSE 'স্টক কমে গেছে: ' END || p.name_bn,
            TRIM(v.label_bn || ' (' || v.sku || ') বাকি আছে ' || v.stock_qty || 'টি'), '/admin/inventory?filter=low', ?
     FROM product_variants v JOIN products p ON p.id = v.product_id
     WHERE v.id = ? AND v.stock_qty <= v.low_stock_threshold AND (v.stock_qty = 0 OR v.stock_qty + ? > v.low_stock_threshold)`,
    app.now, variantId, taken,
  );
}

// ---------------------------------------------------------------------------------
// Reading orders
// ---------------------------------------------------------------------------------

export interface OrderRow {
  id: number;
  order_no: string;
  source: "web" | "admin";
  locale: Lang;
  status: OrderStatus;
  payment_method: string;
  payment_status: PaymentStatus;
  stock_state: "deducted" | "restored";
  customer_id: number | null;
  customer_name: string;
  customer_phone: string;
  district: string;
  area: string;
  address: string;
  note: string;
  subtotal: number;
  discount: number;
  delivery_fee: number;
  total: number;
  delivery_zone_name: string;
  courier_name: string;
  tracking_code: string;
  delivery_note: string;
  close_reason: string;
  created_at: number;
  updated_at: number;
  confirmed_at: number | null;
  shipped_at: number | null;
  delivered_at: number | null;
  closed_at: number | null;
}

export interface OrderItem {
  id: number;
  product_id: number | null;
  variant_id: number | null;
  product_name: string;
  variant_label: string;
  sku: string;
  unit_price: number;
  qty: number;
  line_total: number;
  slug: string | null;
}

export interface OrderEvent {
  id: number;
  type: "status" | "payment" | "courier" | "note" | "edit";
  from_status: OrderStatus | "";
  to_status: OrderStatus | "";
  message: string;
  is_public: number;
  actor_name: string;
  created_at: number;
}

export interface OrderPayment {
  id: number;
  method: string;
  method_name: string;
  amount: number;
  sender_number: string;
  reference: string | null;
  status: "submitted" | "verified" | "rejected";
  review_note: string;
  reviewed_at: number | null;
  created_at: number;
}

export interface OrderDetail {
  order: OrderRow;
  items: OrderItem[];
  events: OrderEvent[];
  payments: OrderPayment[];
  method: { code: string; kind: string; name_bn: string; name_en: string; account_number: string; account_type: string; instructions_bn: string; instructions_en: string } | null;
  paid: number;
  due: number;
}

export async function getOrder(app: App, ref: { id: number } | { orderNo: string }): Promise<OrderDetail | null> {
  const { db } = app;
  const order = "id" in ref ? await db.first<OrderRow>("SELECT * FROM orders WHERE id = ?", ref.id) : await db.first<OrderRow>("SELECT * FROM orders WHERE order_no = ?", ref.orderNo);
  if (!order) return null;
  const [items, events, payments, methods] = await db.readAll<[OrderItem[], OrderEvent[], OrderPayment[], Array<NonNullable<OrderDetail["method"]>>]>([
    db.stmt("SELECT i.*, p.slug FROM order_items i LEFT JOIN products p ON p.id = i.product_id AND p.status = 'published' WHERE i.order_id = ? ORDER BY i.id", order.id),
    db.stmt("SELECT id, type, from_status, to_status, message, is_public, actor_name, created_at FROM order_events WHERE order_id = ? ORDER BY id", order.id),
    db.stmt(
      `SELECT y.id, y.method, COALESCE(m.name_bn, y.method) AS method_name, y.amount, y.sender_number, y.reference, y.status, y.review_note, y.reviewed_at, y.created_at
       FROM order_payments y LEFT JOIN payment_methods m ON m.code = y.method WHERE y.order_id = ? ORDER BY y.id`,
      order.id,
    ),
    db.stmt("SELECT code, kind, name_bn, name_en, account_number, account_type, instructions_bn, instructions_en FROM payment_methods WHERE code = ?", order.payment_method),
  ]);
  const paid = payments.filter((payment) => payment.status === "verified").reduce((sum, payment) => sum + payment.amount, 0);
  return { order, items, events, payments, method: methods[0] ?? null, paid, due: Math.max(0, order.total - paid) };
}

export interface OrderFilters {
  status?: OrderStatus | "open" | null;
  payment?: PaymentStatus | null;
  query?: string;
  from?: number | null;
  /** Exclusive. */
  to?: number | null;
}

export interface OrderListRow {
  id: number;
  order_no: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_name: string;
  customer_name: string;
  customer_phone: string;
  district: string;
  total: number;
  item_count: number;
  first_item: string;
  created_at: number;
}

function orderWhere(filters: OrderFilters): { sql: string; params: SqlValue[] } {
  const parts: string[] = [];
  const params: SqlValue[] = [];
  if (filters.status === "open") parts.push("o.status IN ('new', 'pending', 'confirmed', 'processing')");
  else if (filters.status) {
    parts.push("o.status = ?");
    params.push(filters.status);
  }
  if (filters.payment) {
    parts.push("o.payment_status = ?");
    params.push(filters.payment);
  }
  if (filters.from != null) {
    parts.push("o.created_at >= ?");
    params.push(filters.from);
  }
  if (filters.to != null) {
    parts.push("o.created_at < ?");
    params.push(filters.to);
  }
  const query = toLatinDigits(filters.query ?? "").normalize("NFC").trim().toLowerCase();
  if (query) {
    const digits = query.replace(/\D/g, "");
    const options = ["INSTR(LOWER(o.customer_name), ?) > 0", "INSTR(LOWER(o.tracking_code), ?) > 0"];
    params.push(query, query);
    if (digits.length >= 3) {
      options.push("INSTR(o.customer_phone, ?) > 0", "INSTR(REPLACE(REPLACE(o.order_no, 'BV-', ''), '-', ''), ?) > 0");
      params.push(digits.replace(/^880/, "0"), digits);
    }
    parts.push(`(${options.join(" OR ")})`);
  }
  return { sql: parts.length ? `WHERE ${parts.join(" AND ")}` : "", params };
}

export async function listOrders(app: App, filters: OrderFilters, page: number, pageSize: number): Promise<{ rows: OrderListRow[]; total: number; sum: number }> {
  const { sql, params } = orderWhere(filters);
  const [rows, totals] = await app.db.readAll<[OrderListRow[], Array<{ n: number; sum: number | null }>]>([
    app.db.stmt(
      `SELECT o.id, o.order_no, o.status, o.payment_status, COALESCE(m.name_bn, o.payment_method) AS payment_name, o.customer_name, o.customer_phone, o.district, o.total, o.created_at,
              (SELECT SUM(qty) FROM order_items i WHERE i.order_id = o.id) AS item_count,
              (SELECT TRIM(i.product_name || ' ' || i.variant_label) FROM order_items i WHERE i.order_id = o.id ORDER BY i.id LIMIT 1) AS first_item
       FROM orders o LEFT JOIN payment_methods m ON m.code = o.payment_method ${sql} ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?`,
      ...params, pageSize, (page - 1) * pageSize,
    ),
    app.db.stmt(`SELECT COUNT(*) AS n, SUM(o.total) AS sum FROM orders o ${sql}`, ...params),
  ]);
  return { rows, total: totals[0]?.n ?? 0, sum: totals[0]?.sum ?? 0 };
}

export async function statusCounts(app: App): Promise<Record<OrderStatus, number>> {
  const rows = await app.db.all<{ status: OrderStatus; n: number }>("SELECT status, COUNT(*) AS n FROM orders GROUP BY status");
  const counts: Record<OrderStatus, number> = { new: 0, pending: 0, confirmed: 0, processing: 0, shipped: 0, delivered: 0, cancelled: 0, returned: 0 };
  for (const row of rows) counts[row.status] = row.n;
  return counts;
}

export interface OrderExportRow extends OrderRow {
  items: string;
  paid: number;
}

export const exportOrders = (app: App, filters: OrderFilters, limit = 5000): Promise<OrderExportRow[]> => {
  const { sql, params } = orderWhere(filters);
  return app.db.all<OrderExportRow>(
    `SELECT o.*, (SELECT GROUP_CONCAT(TRIM(i.product_name || ' ' || i.variant_label) || ' x' || i.qty, '; ') FROM order_items i WHERE i.order_id = o.id) AS items,
            (SELECT COALESCE(SUM(amount), 0) FROM order_payments y WHERE y.order_id = o.id AND y.status = 'verified') AS paid
     FROM orders o ${sql} ORDER BY o.created_at DESC LIMIT ?`,
    ...params, limit,
  );
};

// ---------------------------------------------------------------------------------
// Moving an order through the workflow
// ---------------------------------------------------------------------------------

export type ChangeResult = { ok: true } | { ok: false; reason: "missing" | "not_allowed" | "conflict" };

export interface StatusChange {
  orderId: number;
  to: OrderStatus;
  /** Shown to the customer when `isPublic` is true. */
  message?: string;
  reason?: string;
  courierName?: string;
  trackingCode?: string;
  /** For returned parcels: put the goods back on the shelf. */
  restock?: boolean;
}

const RECOUNT_PAYMENT = `UPDATE orders SET updated_at = ?, payment_status = CASE
    WHEN (SELECT COALESCE(SUM(amount), 0) FROM order_payments WHERE order_id = orders.id AND status = 'verified') >= total THEN 'paid'
    WHEN EXISTS (SELECT 1 FROM order_payments WHERE order_id = orders.id AND status = 'submitted') THEN 'submitted'
    WHEN EXISTS (SELECT 1 FROM order_payments WHERE order_id = orders.id AND status = 'rejected')
         AND NOT EXISTS (SELECT 1 FROM order_payments WHERE order_id = orders.id AND status = 'verified') THEN 'rejected'
    ELSE 'unpaid' END
  WHERE id = ? AND payment_status <> 'refunded'`;

export async function changeStatus(app: App, actor: AdminUser, change: StatusChange): Promise<ChangeResult> {
  const { db, now } = app;
  const detail = await getOrder(app, { id: change.orderId });
  if (!detail) return { ok: false, reason: "missing" };
  const { order, items, method, due } = detail;
  if (!canMove(order.status, change.to)) return { ok: false, reason: "not_allowed" };

  const settings = await getSettings(db);
  const isClosing = change.to === "cancelled" || change.to === "returned";
  const restore = order.stock_state === "deducted" && (change.to === "cancelled" || (change.to === "returned" && change.restock === true));
  const statements: D1PreparedStatement[] = [
    // Guard: if someone else moved this order a moment ago, the sub-query is NULL, the insert fails
    // and nothing below happens. Stock can therefore never be restored for an order that was shipped.
    db.stmt(
      `INSERT INTO order_events (order_id, type, from_status, to_status, message, is_public, admin_user_id, actor_name, created_at)
       VALUES ((SELECT id FROM orders WHERE id = ? AND status = ?), 'status', ?, ?, ?, 1, ?, ?, ?)`,
      order.id, order.status, order.status, change.to, change.message ?? "", actor.id, actor.name, now,
    ),
    db.stmt(
      `UPDATE orders SET status = ?, updated_at = ?, stock_state = ?, close_reason = CASE WHEN ? THEN ? ELSE close_reason END,
              courier_name = COALESCE(?, courier_name), tracking_code = COALESCE(?, tracking_code),
              confirmed_at = CASE WHEN ? = 'confirmed' THEN ? ELSE confirmed_at END, shipped_at = CASE WHEN ? = 'shipped' THEN ? ELSE shipped_at END,
              delivered_at = CASE WHEN ? = 'delivered' THEN ? ELSE delivered_at END, closed_at = CASE WHEN ? THEN ? ELSE closed_at END
       WHERE id = ?`,
      change.to, now, restore ? "restored" : order.stock_state, isClosing, change.reason ?? "", change.courierName || null, change.trackingCode || null,
      change.to, now, change.to, now, change.to, now, isClosing || change.to === "delivered", now, order.id,
    ),
    auditStatement(app, actor, { action: "order.status", entityType: "order", entityId: order.order_no, summary: `${STATUS_LABEL.bn[order.status]} থেকে ${STATUS_LABEL.bn[change.to]}${change.reason ? `: ${change.reason}` : ""}` }),
  ];
  if (settings.notifications.statusChange) {
    statements.push(notificationStatement(app, { type: "status_change", title: `${order.order_no}: ${STATUS_LABEL.bn[change.to]}`, body: `${actor.name} পরিবর্তন করেছেন`, link: `/admin/orders/${order.order_no}` }));
  }
  if (restore) {
    const reason = change.to === "cancelled" ? "cancel_restore" : "return_restore";
    for (const item of items.filter((row) => row.variant_id !== null)) {
      statements.push(
        db.stmt("UPDATE product_variants SET stock_qty = stock_qty + ? WHERE id = ?", item.qty, item.variant_id),
        db.stmt(
          `INSERT INTO inventory_movements (variant_id, delta, balance_after, reason, order_id, admin_user_id, created_at)
           SELECT id, ?, stock_qty, ?, ?, ?, ? FROM product_variants WHERE id = ?`,
          item.qty, reason, order.id, actor.id, now, item.variant_id,
        ),
      );
    }
    statements.push(bumpContent(db));
  }
  if (change.to === "delivered" && method?.kind === "cod" && due > 0) {
    statements.push(
      db.stmt(
        "INSERT INTO order_payments (order_id, method, amount, status, review_note, reviewed_by, reviewed_at, created_at) VALUES (?, ?, ?, 'verified', 'ডেলিভারির সময় ক্যাশ সংগ্রহ', ?, ?, ?)",
        order.id, order.payment_method, due, actor.id, now, now,
      ),
      db.stmt(RECOUNT_PAYMENT, now, order.id),
    );
  }
  try {
    await db.batch(statements);
  } catch (error) {
    if (constraintFailed(error, "order_events.order_id") || constraintFailed(error, "inventory_movements")) return { ok: false, reason: "conflict" };
    throw error;
  }
  app.later(deliverPending(app));
  return { ok: true };
}

/**
 * Moves several orders, five at a time. Each one is its own transaction, and the database may be a
 * country away, so one by one would take seconds. Orders that cannot take the step are counted, not forced.
 */
export async function changeStatusMany(app: App, actor: AdminUser, ids: number[], to: OrderStatus): Promise<{ moved: number; skipped: number }> {
  let moved = 0;
  for (const group of chunk(ids.slice(0, 50), 5)) {
    const results = await Promise.all(group.map((orderId) => changeStatus(app, actor, { orderId, to })));
    moved += results.filter((result) => result.ok).length;
  }
  return { moved, skipped: ids.length - moved };
}

export async function addNote(app: App, actor: AdminUser, orderId: number, message: string): Promise<void> {
  await app.db.run(
    "INSERT INTO order_events (order_id, type, message, is_public, admin_user_id, actor_name, created_at) SELECT id, 'note', ?, 0, ?, ?, ? FROM orders WHERE id = ?",
    message, actor.id, actor.name, app.now, orderId,
  );
}

export interface OrderEdit {
  orderId: number;
  name: string;
  phone: string;
  district: string;
  area: string;
  address: string;
  note: string;
  discount: number;
  deliveryFee: number;
}

/** Contact details and charges can change until the parcel leaves. Items cannot, so stock stays exact. */
export async function editOrder(app: App, actor: AdminUser, edit: OrderEdit): Promise<ChangeResult> {
  const order = await app.db.first<OrderRow>("SELECT * FROM orders WHERE id = ?", edit.orderId);
  if (!order) return { ok: false, reason: "missing" };
  if (!["new", "pending", "confirmed", "processing"].includes(order.status)) return { ok: false, reason: "not_allowed" };
  const discount = Math.min(edit.discount, order.subtotal);
  const total = order.subtotal - discount + edit.deliveryFee;
  const summary = total === order.total ? "ঠিকানা বা যোগাযোগের তথ্য বদলানো হয়েছে" : `মোট ${formatTaka(order.total)} থেকে ${formatTaka(total)}`;
  try {
    await app.db.batch([
      app.db.stmt(
        `INSERT INTO order_events (order_id, type, message, is_public, admin_user_id, actor_name, created_at)
         VALUES ((SELECT id FROM orders WHERE id = ? AND updated_at = ?), 'edit', ?, ?, ?, ?, ?)`,
        order.id, order.updated_at, summary, total !== order.total, actor.id, actor.name, app.now,
      ),
      app.db.stmt(
        `UPDATE orders SET customer_name = ?, customer_phone = ?, district = ?, area = ?, address = ?, note = ?, discount = ?, delivery_fee = ?, total = ?, updated_at = ? WHERE id = ?`,
        edit.name, edit.phone, edit.district, edit.area, edit.address, edit.note, discount, edit.deliveryFee, total, app.now, order.id,
      ),
      app.db.stmt(RECOUNT_PAYMENT, app.now, order.id),
      auditStatement(app, actor, { action: "order.edited", entityType: "order", entityId: order.order_no, summary }),
    ]);
  } catch (error) {
    if (constraintFailed(error, "order_events.order_id")) return { ok: false, reason: "conflict" };
    throw error;
  }
  return { ok: true };
}

export async function saveCourier(app: App, actor: AdminUser, input: { orderId: number; courierName: string; trackingCode: string; deliveryNote: string }): Promise<void> {
  await app.db.batch([
    app.db.stmt("UPDATE orders SET courier_name = ?, tracking_code = ?, delivery_note = ?, updated_at = ? WHERE id = ?", input.courierName, input.trackingCode, input.deliveryNote, app.now, input.orderId),
    app.db.stmt(
      "INSERT INTO order_events (order_id, type, message, is_public, admin_user_id, actor_name, created_at) SELECT id, 'courier', ?, 1, ?, ?, ? FROM orders WHERE id = ? AND ? <> ''",
      [input.courierName, input.trackingCode].filter(Boolean).join(", "), actor.id, actor.name, app.now, input.orderId, input.courierName + input.trackingCode,
    ),
    auditStatement(app, actor, { action: "order.courier", entityType: "order", entityId: input.orderId, summary: `${input.courierName} ${input.trackingCode}` }),
  ]);
}

// ---------------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------------

export type PaymentResult = { ok: true } | { ok: false; reason: "missing" | "closed" | "used" | "too_many" | "handled" };

/** A customer sends a bKash or Nagad reference. It only ever counts as "waiting to be checked". */
export async function submitPayment(app: App, input: { orderId: number; sender: string; reference: string }): Promise<PaymentResult> {
  const detail = await getOrder(app, { id: input.orderId });
  if (!detail) return { ok: false, reason: "missing" };
  const { order, method, due, payments } = detail;
  if (["cancelled", "returned"].includes(order.status) || method?.kind !== "manual" || due === 0) return { ok: false, reason: "closed" };
  if (payments.some((payment) => payment.status === "submitted")) return { ok: false, reason: "handled" };
  if (payments.length >= 6) return { ok: false, reason: "too_many" };
  try {
    await app.db.batch([
      app.db.stmt(
        "INSERT INTO order_payments (order_id, method, amount, sender_number, reference, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        order.id, order.payment_method, due, normalizePhone(input.sender) ?? "", normalizeReference(input.reference), app.now,
      ),
      app.db.stmt(RECOUNT_PAYMENT, app.now, order.id),
      app.db.stmt("INSERT INTO order_events (order_id, type, message, is_public, created_at) VALUES (?, 'payment', 'কাস্টমার পেমেন্টের তথ্য পাঠিয়েছেন', 1, ?)", order.id, app.now),
      notificationStatement(app, { type: "payment_submitted", title: `পেমেন্ট যাচাই করুন: ${order.order_no}`, body: `${method.name_bn}, ${formatTaka(due)}`, link: "/admin/payments" }),
    ]);
  } catch (error) {
    if (constraintFailed(error, "order_payments.reference")) return { ok: false, reason: "used" };
    throw error;
  }
  app.later(deliverPending(app));
  return { ok: true };
}

export async function reviewPayment(app: App, actor: AdminUser, input: { paymentId: number; accept: boolean; amount: number; note: string }): Promise<PaymentResult> {
  const payment = await app.db.first<{ order_id: number; order_no: string; reference: string | null }>(
    "SELECT y.order_id, o.order_no, y.reference FROM order_payments y JOIN orders o ON o.id = y.order_id WHERE y.id = ?",
    input.paymentId,
  );
  if (!payment) return { ok: false, reason: "missing" };
  const message = input.accept ? `${formatTaka(input.amount)} পেমেন্ট যাচাই করা হয়েছে` : `পেমেন্ট মেলেনি${input.note ? `: ${input.note}` : ""}`;
  try {
    await app.db.batch([
      app.db.stmt(
        `INSERT INTO order_events (order_id, type, message, is_public, admin_user_id, actor_name, created_at)
         VALUES ((SELECT order_id FROM order_payments WHERE id = ? AND status = 'submitted'), 'payment', ?, 1, ?, ?, ?)`,
        input.paymentId, message, actor.id, actor.name, app.now,
      ),
      app.db.stmt(
        "UPDATE order_payments SET status = ?, amount = CASE WHEN ? THEN ? ELSE amount END, review_note = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?",
        input.accept ? "verified" : "rejected", input.accept, input.amount, input.note, actor.id, app.now, input.paymentId,
      ),
      app.db.stmt(RECOUNT_PAYMENT, app.now, payment.order_id),
      auditStatement(app, actor, { action: input.accept ? "payment.verified" : "payment.rejected", entityType: "order", entityId: payment.order_no, summary: `${payment.reference ?? ""} ${message}` }),
    ]);
  } catch (error) {
    if (constraintFailed(error, "order_events.order_id")) return { ok: false, reason: "handled" };
    throw error;
  }
  return { ok: true };
}

/** For money the owner received and checked personally, for example over the phone. */
export async function recordPayment(app: App, actor: AdminUser, input: { orderId: number; method: string; amount: number; reference: string; note: string }): Promise<PaymentResult> {
  const order = await app.db.first<{ order_no: string }>("SELECT order_no FROM orders WHERE id = ?", input.orderId);
  if (!order) return { ok: false, reason: "missing" };
  const reference = normalizeReference(input.reference) || null;
  try {
    await app.db.batch([
      app.db.stmt(
        "INSERT INTO order_payments (order_id, method, amount, reference, status, review_note, reviewed_by, reviewed_at, created_at) VALUES (?, ?, ?, ?, 'verified', ?, ?, ?, ?)",
        input.orderId, input.method, input.amount, reference, input.note, actor.id, app.now, app.now,
      ),
      app.db.stmt(RECOUNT_PAYMENT, app.now, input.orderId),
      app.db.stmt("INSERT INTO order_events (order_id, type, message, is_public, admin_user_id, actor_name, created_at) VALUES (?, 'payment', ?, 1, ?, ?, ?)", input.orderId, `${formatTaka(input.amount)} পেমেন্ট গ্রহণ করা হয়েছে`, actor.id, actor.name, app.now),
      auditStatement(app, actor, { action: "payment.recorded", entityType: "order", entityId: order.order_no, summary: formatTaka(input.amount) }),
    ]);
  } catch (error) {
    if (constraintFailed(error, "order_payments.reference")) return { ok: false, reason: "used" };
    throw error;
  }
  return { ok: true };
}

export async function markRefunded(app: App, actor: AdminUser, orderId: number): Promise<ChangeResult> {
  const { changes } = await app.db.run(
    "UPDATE orders SET payment_status = 'refunded', updated_at = ? WHERE id = ? AND status IN ('cancelled', 'returned') AND EXISTS (SELECT 1 FROM order_payments WHERE order_id = orders.id AND status = 'verified')",
    app.now, orderId,
  );
  if (!changes) return { ok: false, reason: "not_allowed" };
  await app.db.batch([
    app.db.stmt("INSERT INTO order_events (order_id, type, message, is_public, admin_user_id, actor_name, created_at) VALUES (?, 'payment', 'টাকা ফেরত দেওয়া হয়েছে', 1, ?, ?, ?)", orderId, actor.id, actor.name, app.now),
    auditStatement(app, actor, { action: "payment.refunded", entityType: "order", entityId: orderId }),
  ]);
  return { ok: true };
}

export interface PaymentQueueRow {
  id: number;
  order_id: number;
  order_no: string;
  customer_name: string;
  customer_phone: string;
  method_name: string;
  amount: number;
  total: number;
  sender_number: string;
  reference: string | null;
  status: "submitted" | "verified" | "rejected";
  review_note: string;
  created_at: number;
  reviewed_at: number | null;
}

export const listPayments = (app: App, status: "submitted" | "verified" | "rejected", limit = 100) =>
  app.db.all<PaymentQueueRow>(
    `SELECT y.id, y.order_id, o.order_no, o.customer_name, o.customer_phone, COALESCE(m.name_bn, y.method) AS method_name, y.amount, o.total, y.sender_number, y.reference, y.status, y.review_note, y.created_at, y.reviewed_at
     FROM order_payments y JOIN orders o ON o.id = y.order_id LEFT JOIN payment_methods m ON m.code = y.method
     WHERE y.status = ? ORDER BY CASE WHEN y.status = 'submitted' THEN y.id ELSE -y.id END LIMIT ?`,
    status, limit,
  );

// ---------------------------------------------------------------------------------
// Customer access to their own order
// ---------------------------------------------------------------------------------

const ACCESS_COOKIE = "bov_orders";

/** Reuses this browser's token or makes a new one. The cookie is set only when `setCookie` is not null. */
export async function browserToken(request: Request): Promise<{ hash: string; setCookie: string }> {
  const name = secureName(request, ACCESS_COOKIE);
  const current = readCookie(request, name);
  const token = current && /^[a-f0-9]{64}$/.test(current) ? current : randomToken();
  return { hash: await sha256(token), setCookie: makeCookie(request, name, token, { maxAge: ACCESS_MS / 1000 }) };
}

export async function getOwnOrder(app: App, request: Request, orderNo: string): Promise<OrderDetail | null> {
  const token = readCookie(request, secureName(request, ACCESS_COOKIE));
  if (!token) return null;
  const allowed = await app.db.first(
    "SELECT 1 FROM order_access a JOIN orders o ON o.id = a.order_id WHERE a.token_hash = ? AND o.order_no = ? AND a.expires_at > ?",
    await sha256(token), orderNo, app.now,
  );
  return allowed ? getOrder(app, { orderNo }) : null;
}

export type LookupResult = { ok: true; orderNo: string; setCookie: string } | { ok: false; reason: "not_found" | "slow_down" };

/** Needs both the order number and its phone number. The answer never says which of the two was wrong. */
export async function lookupOrder(app: App, request: Request, orderNoInput: string, phoneInput: string): Promise<LookupResult> {
  const orderNo = normalizeOrderNo(orderNoInput);
  const phone = normalizePhone(phoneInput);
  const allowed = await Promise.all([
    // Wide per address, because a whole mobile network can share one. Tight per order, against guessing phone numbers.
    withinLimit(app, { name: "lookup-ip", key: app.ip, max: 60, windowSeconds: 900 }),
    withinLimit(app, { name: "lookup-order", key: orderNo ?? "none", max: 8, windowSeconds: 900 }),
  ]);
  if (allowed.includes(false)) return { ok: false, reason: "slow_down" };
  if (!orderNo || !phone) return { ok: false, reason: "not_found" };
  const order = await app.db.first<{ id: number }>("SELECT id FROM orders WHERE order_no = ? AND customer_phone = ?", orderNo, phone);
  if (!order) return { ok: false, reason: "not_found" };
  const access = await browserToken(request);
  await app.db.run(
    "INSERT INTO order_access (token_hash, order_id, expires_at) VALUES (?, ?, ?) ON CONFLICT (token_hash, order_id) DO UPDATE SET expires_at = excluded.expires_at",
    access.hash, order.id, app.now + ACCESS_MS,
  );
  return { ok: true, orderNo, setCookie: access.setCookie };
}

type PrintItem = Omit<OrderItem, "slug"> & { order_id: number };

export interface PrintOrder {
  order: OrderRow;
  items: PrintItem[];
  methodName: string;
  paid: number;
  due: number;
}

/** Up to 30 invoices with one trip to the database. */
export async function getOrdersForPrint(app: App, ids: number[]): Promise<PrintOrder[]> {
  const wanted = ids.slice(0, 30);
  if (!wanted.length) return [];
  const { db } = app;
  const list = placeholders(wanted);
  const [orders, items, payments, methods] = await db.readAll<[OrderRow[], PrintItem[], Array<{ order_id: number; paid: number }>, Array<{ code: string; name_bn: string }>]>([
    db.stmt(`SELECT * FROM orders WHERE id IN (${list}) ORDER BY created_at, id`, ...wanted),
    db.stmt(`SELECT * FROM order_items WHERE order_id IN (${list}) ORDER BY id`, ...wanted),
    db.stmt(`SELECT order_id, SUM(amount) AS paid FROM order_payments WHERE status = 'verified' AND order_id IN (${list}) GROUP BY order_id`, ...wanted),
    db.stmt("SELECT code, name_bn FROM payment_methods"),
  ]);
  return orders.map((order) => {
    const paid = payments.find((row) => row.order_id === order.id)?.paid ?? 0;
    return { order, items: items.filter((item) => item.order_id === order.id), methodName: methods.find((method) => method.code === order.payment_method)?.name_bn ?? order.payment_method, paid, due: Math.max(0, order.total - paid) };
  });
}
