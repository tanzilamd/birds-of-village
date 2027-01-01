import { DAY_MS, dayNumberStart, dhakaDayNumber, dhakaDayStart, dhakaMonthStart } from "~/core/dates";
import type { OrderStatus } from "~/core/order-status";
import type { App } from "../context.server";

/**
 * How the dashboard counts money. The same words are shown to the owner next to the numbers.
 *
 *   Sales     = subtotal minus discount of orders DELIVERED in the period. Delivery charges are not
 *               included and are shown separately. Cancelled and returned orders never count.
 *   On the way = full total of orders that are confirmed, being packed or shipped right now.
 *   New orders = orders PLACED in the period, whatever happened to them later.
 *
 * Days begin at midnight in Bangladesh.
 */
export type Period = "today" | "7d" | "30d" | "month";
export const PERIODS: ReadonlyArray<{ id: Period; label: string }> = [
  { id: "today", label: "আজ" }, { id: "7d", label: "৭ দিন" }, { id: "30d", label: "৩০ দিন" }, { id: "month", label: "এই মাস" },
];

export function periodStart(period: Period, now: number): number {
  const today = dhakaDayStart(now);
  if (period === "today") return today;
  if (period === "7d") return today - 6 * DAY_MS;
  if (period === "30d") return today - 29 * DAY_MS;
  return dhakaMonthStart(now);
}

export interface DayPoint {
  day: number;
  orders: number;
  sales: number;
}

export interface Dashboard {
  placed: { count: number; value: number };
  delivered: { count: number; sales: number; delivery: number };
  closedBadly: { cancelled: number; returned: number };
  onTheWay: { count: number; value: number };
  byStatus: Record<OrderStatus, number>;
  paymentsToCheck: number;
  reviewsToCheck: number;
  stock: { low: number; out: number; items: Array<{ variant_id: number; product_id: number; name: string; label: string; stock_qty: number; low_stock_threshold: number }> };
  series: DayPoint[];
  topProducts: Array<{ product_id: number | null; name: string; qty: number; sales: number }>;
}

const DAY_SQL = (column: string) => `(${column} + 21600000) / 86400000`;

export async function getDashboard(app: App, period: Period): Promise<Dashboard> {
  const { db, now } = app;
  const from = periodStart(period, now);
  const today = dhakaDayNumber(now);
  const firstDay = today - 13;
  const chartFrom = dayNumberStart(firstDay);
  type N = { n: number };
  const [placed, delivered, badly, onWay, status, payments, reviews, stockTotals, stockItems, placedDays, salesDays, top] = await db.readAll<
    [Array<N & { value: number }>, Array<N & { sales: number; delivery: number }>, Array<{ cancelled: number; returned: number }>, Array<N & { value: number }>, Array<N & { status: OrderStatus }>, N[], N[], Array<{ low: number; out: number }>, Dashboard["stock"]["items"], Array<N & { day: number }>, Array<{ day: number; sales: number }>, Dashboard["topProducts"]]
  >([
    db.stmt("SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS value FROM orders WHERE created_at >= ?", from),
    db.stmt("SELECT COUNT(*) AS n, COALESCE(SUM(subtotal - discount), 0) AS sales, COALESCE(SUM(delivery_fee), 0) AS delivery FROM orders WHERE status = 'delivered' AND delivered_at >= ?", from),
    db.stmt("SELECT COALESCE(SUM(status = 'cancelled'), 0) AS cancelled, COALESCE(SUM(status = 'returned'), 0) AS returned FROM orders WHERE status IN ('cancelled', 'returned') AND closed_at >= ?", from),
    db.stmt("SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS value FROM orders WHERE status IN ('confirmed', 'processing', 'shipped')"),
    db.stmt("SELECT status, COUNT(*) AS n FROM orders GROUP BY status"),
    db.stmt("SELECT COUNT(*) AS n FROM order_payments WHERE status = 'submitted'"),
    db.stmt("SELECT COUNT(*) AS n FROM reviews WHERE status = 'pending'"),
    db.stmt(
      `SELECT COALESCE(SUM(v.stock_qty > 0 AND v.stock_qty <= v.low_stock_threshold), 0) AS low, COALESCE(SUM(v.stock_qty = 0), 0) AS out
       FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.is_active = 1 AND p.status = 'published'`,
    ),
    db.stmt(
      `SELECT v.id AS variant_id, p.id AS product_id, p.name_bn AS name, v.label_bn AS label, v.stock_qty, v.low_stock_threshold FROM product_variants v JOIN products p ON p.id = v.product_id
       WHERE v.is_active = 1 AND p.status = 'published' AND v.stock_qty <= v.low_stock_threshold ORDER BY v.stock_qty, p.name_bn LIMIT 6`,
    ),
    db.stmt(`SELECT ${DAY_SQL("created_at")} AS day, COUNT(*) AS n FROM orders WHERE created_at >= ? GROUP BY day`, chartFrom),
    db.stmt(`SELECT ${DAY_SQL("delivered_at")} AS day, SUM(subtotal - discount) AS sales FROM orders WHERE status = 'delivered' AND delivered_at >= ? GROUP BY day`, chartFrom),
    db.stmt(
      `SELECT i.product_id, MAX(i.product_name) AS name, SUM(i.qty) AS qty, SUM(i.line_total) AS sales FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE o.status = 'delivered' AND o.delivered_at >= ? GROUP BY COALESCE(i.product_id, i.product_name) ORDER BY qty DESC, sales DESC LIMIT 5`,
      from,
    ),
  ]);
  const byStatus: Record<OrderStatus, number> = { new: 0, pending: 0, confirmed: 0, processing: 0, shipped: 0, delivered: 0, cancelled: 0, returned: 0 };
  for (const row of status) byStatus[row.status] = row.n;
  return {
    placed: { count: placed[0]?.n ?? 0, value: placed[0]?.value ?? 0 },
    delivered: { count: delivered[0]?.n ?? 0, sales: delivered[0]?.sales ?? 0, delivery: delivered[0]?.delivery ?? 0 },
    closedBadly: badly[0] ?? { cancelled: 0, returned: 0 },
    onTheWay: { count: onWay[0]?.n ?? 0, value: onWay[0]?.value ?? 0 },
    byStatus, paymentsToCheck: payments[0]?.n ?? 0, reviewsToCheck: reviews[0]?.n ?? 0,
    stock: { low: stockTotals[0]?.low ?? 0, out: stockTotals[0]?.out ?? 0, items: stockItems }, topProducts: top,
    series: Array.from({ length: 14 }, (_, index) => {
      const day = firstDay + index;
      return { day, orders: placedDays.find((row) => row.day === day)?.n ?? 0, sales: salesDays.find((row) => row.day === day)?.sales ?? 0 };
    }),
  };
}

export interface AdminBadges {
  newOrders: number;
  payments: number;
  reviews: number;
  unread: number;
}

/** Small counters for the menu. One light query, refreshed while the dashboard is open. */
export async function adminBadges(app: App): Promise<AdminBadges> {
  const row = await app.db.first<AdminBadges>(
    `SELECT (SELECT COUNT(*) FROM orders WHERE status = 'new') AS newOrders, (SELECT COUNT(*) FROM order_payments WHERE status = 'submitted') AS payments,
            (SELECT COUNT(*) FROM reviews WHERE status = 'pending') AS reviews, (SELECT COUNT(*) FROM notifications WHERE read_at IS NULL) AS unread`,
  );
  return row ?? { newOrders: 0, payments: 0, reviews: 0, unread: 0 };
}

export interface ActivityRow {
  id: number;
  user_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  created_at: number;
}

export const recentActivity = (app: App, limit = 8) =>
  app.db.all<ActivityRow>("SELECT id, user_name, action, entity_type, entity_id, summary, created_at FROM audit_logs WHERE action NOT IN ('login', 'login.failed') ORDER BY id DESC LIMIT ?", limit);

/** What still has to be filled in before the shop can really sell. Shown on the dashboard until done. */
export interface SetupStep {
  id: string;
  title: string;
  help: string;
  href: string;
  done: boolean;
  required: boolean;
}

export async function setupSteps(app: App): Promise<SetupStep[]> {
  const row = await app.db.first<Record<"zones" | "missingFee" | "products" | "images" | "pages" | "manualMissing" | "payments", number> & { contact: string | null }>(
    `SELECT (SELECT COUNT(*) FROM delivery_zones WHERE is_active = 1 AND fee IS NOT NULL) AS zones, (SELECT COUNT(*) FROM delivery_zones WHERE is_active = 1 AND fee IS NULL) AS missingFee,
            (SELECT COUNT(*) FROM products WHERE status = 'published') AS products, (SELECT COUNT(DISTINCT product_id) FROM product_images) AS images,
            (SELECT COUNT(*) FROM pages WHERE is_published = 0 AND owner_note <> '') AS pages, (SELECT COUNT(*) FROM payment_methods WHERE is_enabled = 1) AS payments,
            (SELECT COUNT(*) FROM payment_methods WHERE is_enabled = 1 AND kind = 'manual' AND account_number = '') AS manualMissing,
            (SELECT json_extract(value, '$.phone') FROM settings WHERE key = 'contact') AS contact`,
  );
  if (!row) return [];
  return [
    { id: "contact", title: "ফোন ও WhatsApp নম্বর দিন", help: "কাস্টমার এই নম্বরেই যোগাযোগ করবেন।", href: "/admin/settings", done: Boolean(row.contact), required: true },
    { id: "delivery", title: "ডেলিভারি চার্জ ঠিক করুন", help: "চার্জ না বসানো পর্যন্ত ওই এলাকার অর্ডার নেওয়া যাবে না।", href: "/admin/settings/delivery", done: row.zones > 0 && row.missingFee === 0, required: true },
    { id: "payment", title: "পেমেন্ট পদ্ধতি দেখে নিন", help: "bKash বা Nagad চালু করলে নিজের নম্বর দিন।", href: "/admin/settings/payments", done: row.payments > 0 && row.manualMissing === 0, required: true },
    { id: "product", title: "প্রথম পণ্য প্রকাশ করুন", help: "ছবি, দাম ও স্টক দিয়ে পণ্য যোগ করুন।", href: "/admin/products/new", done: row.products > 0, required: true },
    { id: "images", title: "পণ্যের ছবি দিন", help: "নিজের তোলা পরিষ্কার ছবি সবচেয়ে ভালো কাজ করে।", href: "/admin/products", done: row.images > 0, required: false },
    { id: "pages", title: "নীতিমালার খসড়া দেখে প্রকাশ করুন", help: "ফেরত, ডেলিভারি ও শর্তাবলি পাতা আপনার অনুমোদনের অপেক্ষায়।", href: "/admin/pages", done: row.pages === 0, required: false },
  ];
}
