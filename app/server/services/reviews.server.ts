import type { AdminUser, App } from "../context.server";
import { constraintFailed } from "../db.server";
import { auditStatement } from "./audit.server";
import { deliverPending, notificationStatement } from "./notifications.server";

export interface PublicReview {
  id: number;
  customer_name: string;
  rating: number;
  body: string;
  created_at: number;
  product_name: string;
  product_slug: string;
}

export interface ReviewSummary {
  count: number;
  average: number;
}

/** First name plus an initial at most. Full names from orders are never shown in public. */
const publicName = (name: string): string => {
  const [first = "কাস্টমার", second] = name.trim().split(/\s+/);
  return second ? `${first} ${[...second][0]}.` : first;
};

const toPublic = (row: PublicReview): PublicReview => ({ ...row, customer_name: publicName(row.customer_name) });

export async function reviewsForProduct(app: App, productId: number): Promise<{ reviews: PublicReview[]; summary: ReviewSummary }> {
  const [reviews, summary] = await app.db.readAll<[PublicReview[], Array<{ count: number; average: number | null }>]>([
    app.db.stmt(
      `SELECT r.id, r.customer_name, r.rating, r.body, r.created_at, p.name_bn AS product_name, p.slug AS product_slug
       FROM reviews r JOIN products p ON p.id = r.product_id WHERE r.product_id = ? AND r.status = 'approved' ORDER BY r.id DESC LIMIT 30`,
      productId,
    ),
    app.db.stmt("SELECT COUNT(*) AS count, AVG(rating) AS average FROM reviews WHERE product_id = ? AND status = 'approved'", productId),
  ]);
  return { reviews: reviews.map(toPublic), summary: { count: summary[0]?.count ?? 0, average: summary[0]?.average ?? 0 } };
}

export async function latestReviews(app: App, limit: number): Promise<PublicReview[]> {
  const rows = await app.db.all<PublicReview>(
    `SELECT r.id, r.customer_name, r.rating, r.body, r.created_at, p.name_bn AS product_name, p.slug AS product_slug
     FROM reviews r JOIN products p ON p.id = r.product_id WHERE r.status = 'approved' AND r.body <> '' AND p.status = 'published' ORDER BY r.id DESC LIMIT ?`,
    limit,
  );
  return rows.map(toPublic);
}

export const reviewedProductIds = async (app: App, orderId: number): Promise<number[]> =>
  (await app.db.all<{ product_id: number }>("SELECT product_id FROM reviews WHERE order_id = ?", orderId)).map((row) => row.product_id);

/**
 * The insert reads from the order itself. If the order is not delivered or does not contain the
 * product, nothing is written, so a review is always from a real buyer.
 */
export async function submitReview(app: App, input: { orderId: number; productId: number; rating: number; body: string }): Promise<"ok" | "not_allowed"> {
  try {
    const { changes } = await app.db.run(
      `INSERT INTO reviews (product_id, order_id, customer_name, rating, body, created_at)
       SELECT i.product_id, o.id, o.customer_name, ?, ?, ? FROM orders o JOIN order_items i ON i.order_id = o.id
       WHERE o.id = ? AND o.status = 'delivered' AND i.product_id = ? LIMIT 1`,
      input.rating, input.body, app.now, input.orderId, input.productId,
    );
    if (!changes) return "not_allowed";
  } catch (error) {
    if (constraintFailed(error, "reviews.order_id")) return "not_allowed";
    throw error;
  }
  await notificationStatement(app, { type: "new_review", title: `নতুন রিভিউ: ${input.rating}/5`, body: input.body.slice(0, 200), link: "/admin/reviews" }).run();
  app.later(deliverPending(app));
  return "ok";
}

export interface AdminReviewRow {
  id: number;
  product_name: string;
  product_slug: string;
  order_no: string;
  customer_name: string;
  rating: number;
  body: string;
  status: "pending" | "approved" | "rejected";
  created_at: number;
}

export const listAdminReviews = (app: App, status: string) =>
  app.db.all<AdminReviewRow>(
    `SELECT r.id, p.name_bn AS product_name, p.slug AS product_slug, o.order_no, r.customer_name, r.rating, r.body, r.status, r.created_at
     FROM reviews r JOIN products p ON p.id = r.product_id JOIN orders o ON o.id = r.order_id
     WHERE (? = '' OR r.status = ?) ORDER BY (r.status = 'pending') DESC, r.id DESC LIMIT 200`,
    status, status,
  );

export async function setReviewStatus(app: App, actor: AdminUser, id: number, status: "approved" | "rejected"): Promise<void> {
  await app.db.batch([
    app.db.stmt("UPDATE reviews SET status = ? WHERE id = ?", status, id),
    auditStatement(app, actor, { action: `review.${status}`, entityType: "review", entityId: id }),
  ]);
}
