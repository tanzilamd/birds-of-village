import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { R2Bucket } from "@cloudflare/workers-types";
import { DAY_MS, dhakaDayStart } from "~/core/dates";
import type { Db } from "~/server/db.server";
import * as content from "~/server/services/content.server";
import { forgetCustomer, listCustomers } from "~/server/services/customers.server";
import { splitSql } from "~/server/migrate.server";
import { BACKUP_TABLES, type BackupPart, backupPart, cleanUp, exportBackup, runHourly } from "~/server/services/maintenance.server";
import { deleteMedia, listMedia, saveUpload, serveMedia } from "~/server/services/media.server";
import { deliverPending, notify, telegramStatus } from "~/server/services/notifications.server";
import * as orders from "~/server/services/orders.server";
import { getDashboard, setupSteps } from "~/server/services/reports.server";
import * as reviews from "~/server/services/reviews.server";
import { getSettings, loadSite, saveSettings } from "~/server/services/settings.server";
import { guessTopic, syncYouTube } from "~/server/services/youtube.server";
import { type Backup, restoreSql } from "../../scripts/restore-backup.ts";
import { addOwner, addProduct, makeApp, OWNER, setFees, type TestApp, testDatabase } from "./helpers";

let db: Db;
let bucket: R2Bucket;
let app: TestApp;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, bucket, close } = await testDatabase());
  app = makeApp(db);
  await addOwner(db);
});
afterAll(() => close());
afterEach(() => vi.unstubAllGlobals());

const article = (values: Partial<content.ArticleInput> = {}): content.ArticleInput => ({
  id: null, kind: "guide", slug: "", titleBn: "খাঁচা সাজানো", titleEn: "Setting up a cage", excerptBn: "", excerptEn: "", bodyBn: "## শুরু\n\nদাঁড় বসান", bodyEn: "", topicId: null, mediaId: null,
  status: "published", reviewStatus: "owner_reviewed", sources: "", seoTitle: "", seoDescription: "", productIds: [], videoIds: [], ...values,
});

let key = 0;
async function deliveredOrder(phone = "01712345678") {
  const product = await addProduct(app);
  const placed = await orders.placeOrder(app, {
    lines: [{ variantId: product.variants[0]!.id, qty: 1, seenPrice: 200 }], customer: { name: "আব্দুল করিম মিয়া", phone, district: "dhaka", area: "", address: "ঠিকানা", note: "" },
    paymentMethod: "cod", payment: null, idempotencyKey: `content-${(key += 1)}`, locale: "bn", expectedTotal: null, source: "web", accessTokenHash: null,
  });
  if (!placed.ok) throw new Error(placed.problem);
  for (const to of ["confirmed", "shipped", "delivered"] as const) await orders.changeStatus(app, OWNER, { orderId: placed.orderId, to });
  return { product, orderId: placed.orderId };
}

describe("starter content", () => {
  it("is safe to publish as it is", async () => {
    expect(await db.count("SELECT COUNT(*) AS n FROM products")).toBe(0);
    expect(await db.count("SELECT COUNT(*) AS n FROM reviews")).toBe(0);
    expect(await db.count("SELECT COUNT(*) AS n FROM delivery_zones WHERE fee IS NOT NULL")).toBe(0);
    expect(await db.count("SELECT COUNT(*) AS n FROM payment_methods WHERE account_number <> ''")).toBe(0);
    expect(await db.count("SELECT COUNT(*) AS n FROM articles WHERE status <> 'draft' OR review_status <> 'needs_review' OR sources = ''")).toBe(0);
    // Text that still needs the owner's decision must never be visible.
    expect(await db.count("SELECT COUNT(*) AS n FROM pages WHERE is_published = 1 AND body_bn LIKE '%[মালিক%'")).toBe(0);
    expect(await db.count("SELECT COUNT(*) AS n FROM faqs WHERE is_visible = 1 AND answer_bn LIKE '%[মালিক%'")).toBe(0);
    const { site } = await loadSite(app);
    expect(site.settings.contact.phone).toBe("");
    expect(site.pages.map((page) => page.slug)).toEqual(["about", "privacy"]);
  });
  it("tells the owner what is still missing", async () => {
    const steps = await setupSteps(app);
    expect(steps.filter((step) => step.required && !step.done).map((step) => step.id)).toEqual(["contact", "delivery", "product"]);
  });
});

describe("guides and videos", () => {
  it("publishes, finds and links them", async () => {
    await setFees(db);
    const product = await addProduct(app, { nameBn: "দাঁড়" });
    const video = (await db.first<{ id: number }>("SELECT id FROM videos WHERE youtube_id = 'QINt0FTFGl0'"))!;
    const saved = await content.saveArticle(app, OWNER, article({ productIds: [product.id], videoIds: [video.id] }));
    const detail = (await content.getArticle(app, "guide", saved.slug))!;
    expect(detail.products.map((item) => item.name_bn)).toEqual(["দাঁড়"]);
    expect(detail.videos.map((item) => item.youtube_id)).toEqual(["QINt0FTFGl0"]);
    expect((await content.articlesForProduct(app, product.id)).map((item) => item.slug)).toEqual([saved.slug]);
    expect((await content.listArticles(app, { kind: "guide", query: "দাঁড় বসান" })).total).toBe(1);
    expect((await content.listArticles(app, { kind: "blog" })).total).toBe(0);
    expect(await content.getArticle(app, "blog", saved.slug)).toBeNull();
    const page = (await content.getVideo(app, "QINt0FTFGl0"))!;
    expect(page.articles.map((item) => item.slug)).toEqual([saved.slug]);
  });
  it("keeps drafts private and refuses the same video twice", async () => {
    const draft = await content.saveArticle(app, OWNER, article({ titleEn: "Hidden draft", status: "draft" }));
    expect(await content.getArticle(app, "guide", draft.slug)).toBeNull();
    const video = { id: null, youtubeId: "hpq7mheBdqk", titleBn: "নকল", titleEn: "", descriptionBn: "", topicId: null, isFeatured: false, isVisible: true, publishedAt: null, productIds: [] };
    expect(await content.saveVideo(app, OWNER, video)).toBe(false);
  });
  it("shows banners and announcements only inside their dates", async () => {
    const add = (title: string, starts: number | null, ends: number | null) => content.saveSimple(app, OWNER, "banners", null, { title_bn: title, starts_at: starts, ends_at: ends });
    await add("চলছে", app.now - 1000, app.now + 1000);
    await add("শেষ", null, app.now - 1);
    await add("আসছে", app.now + 1000, null);
    expect((await content.listBanners(app)).map((banner) => banner.title_bn)).toEqual(["চলছে"]);
    expect(await content.listBanners(app, { all: true })).toHaveLength(3);
  });
});

describe("reviews", () => {
  it("come only from delivered orders, once per product, and wait for approval", async () => {
    const { product, orderId } = await deliveredOrder();
    const other = await addProduct(app);
    const write = (productId: number) => reviews.submitReview(app, { orderId, productId, rating: 5, body: "ভালো ছিল" });
    expect(await write(other.id)).toBe("not_allowed");
    expect(await write(product.id)).toBe("ok");
    expect(await write(product.id)).toBe("not_allowed");
    expect((await reviews.reviewsForProduct(app, product.id)).summary.count).toBe(0);
    const pending = (await reviews.listAdminReviews(app, "pending"))[0]!;
    await reviews.setReviewStatus(app, OWNER, pending.id, "approved");
    const shown = await reviews.reviewsForProduct(app, product.id);
    expect(shown.summary).toEqual({ count: 1, average: 5 });
    expect(shown.reviews[0]!.customer_name).toBe("আব্দুল ক.");
  });
});

describe("pictures", () => {
  const png = (width: number, height: number) => {
    const bytes = new Uint8Array(64);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(bytes.buffer).setUint32(16, width);
    new DataView(bytes.buffer).setUint32(20, height);
    return bytes;
  };
  const file = (bytes: Uint8Array<ArrayBuffer> | string, name = "a.png") => new File([bytes], name, { type: "image/png" });

  it.each(["r2", "d1"] as const)("are stored, served and deleted with %s", async (storage) => {
    const target = makeApp(db, { env: storage === "r2" ? { MEDIA: bucket } : {} });
    const result = await saveUpload(target, OWNER, [file(png(400, 300)), file(png(800, 600))], "নমুনা");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.image).toMatchObject({ widths: [400, 800], w: 800, h: 600, ext: "png" });
    const response = await serveMedia(target, `${result.image.id}-400.png`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Cache-Control")).toContain("immutable");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(png(400, 300));

    const product = await addProduct(target, { mediaIds: [result.image.id] });
    expect(await deleteMedia(target, OWNER, result.image.id)).toBe(false);
    await db.run("DELETE FROM products WHERE id = ?", product.id);
    expect(await deleteMedia(target, OWNER, result.image.id)).toBe(true);
    expect((await serveMedia(target, `${result.image.id}-400.png`)).status).toBe(404);
  });
  it("must really be pictures, whatever the file is called", async () => {
    const refuse = async (input: File[]) => expect((await saveUpload(app, OWNER, input, "")).ok).toBe(false);
    await refuse([]);
    await refuse([file("<svg onload=alert(1)>", "photo.png")]);
    await refuse([file("<?php echo 1;", "photo.png")]);
    await refuse([file(png(9000, 10))]);
    await refuse([file(new Uint8Array(2_000_000))]);
    expect((await listMedia(app, 1, 10)).total).toBe(0);
    expect((await serveMedia(app, "../settings")).status).toBe(404);
  });
});

describe("customers", () => {
  it("can be forgotten once nothing is on its way, and the sales figures stay", async () => {
    const { orderId } = await deliveredOrder("01611111111");
    const customer = (await listCustomers(app, { query: "01611111111", district: "", sort: "recent", page: 1, pageSize: 5 })).rows[0]!;
    expect(customer).toMatchObject({ orders: 1, delivered: 1, failed: 0, spent: 260 });
    await db.run("UPDATE orders SET status = 'shipped' WHERE id = ?", orderId);
    expect(await forgetCustomer(app, OWNER, customer.id)).toBe("open_orders");
    await db.run("UPDATE orders SET status = 'delivered' WHERE id = ?", orderId);
    expect(await forgetCustomer(app, OWNER, customer.id)).toBe("ok");
    const { order } = (await orders.getOrder(app, { id: orderId }))!;
    expect(order).toMatchObject({ customer_phone: "", address: "", total: 260, customer_id: null });
    expect(JSON.stringify(await db.all("SELECT * FROM customers"))).not.toContain("01611111111");
  });
});

describe("dashboard numbers", () => {
  it("count sales on delivery, without delivery charges, cancelled or returned orders", async () => {
    const fresh = await testDatabase();
    try {
      const shop = makeApp(fresh.db);
      await addOwner(fresh.db);
      await setFees(fresh.db);
      const id = (await addProduct(shop, {})).variants[0]!.id;
      const place = async (n: number) => {
        const result = await orders.placeOrder(shop, { lines: [{ variantId: id, qty: 1, seenPrice: 200 }], customer: { name: "ক", phone: "01712345678", district: "dhaka", area: "", address: "ঠিকানা", note: "" }, paymentMethod: "cod", payment: null, idempotencyKey: `dash-${n}`, locale: "bn", expectedTotal: null, source: "web", accessTokenHash: null });
        return result.ok ? result.orderId : 0;
      };
      const [a, b, c, d] = [await place(1), await place(2), await place(3), await place(4)];
      const move = async (orderId: number, ...steps: Array<"confirmed" | "shipped" | "delivered" | "cancelled" | "returned">) => {
        for (const to of steps) await orders.changeStatus(shop, OWNER, { orderId, to });
      };
      await move(a, "confirmed", "shipped", "delivered");
      await move(b, "cancelled");
      await move(c, "confirmed", "shipped", "delivered", "returned");
      await move(d, "confirmed");
      const report = await getDashboard(shop, "today");
      expect(report.placed).toEqual({ count: 4, value: 1040, n: undefined });
      expect(report.delivered).toEqual({ count: 1, sales: 200, delivery: 60 });
      expect(report.closedBadly).toEqual({ cancelled: 1, returned: 1 });
      expect(report.onTheWay).toEqual({ count: 1, value: 260 });
      expect(report.series).toHaveLength(14);
      expect(report.series.at(-1)).toMatchObject({ orders: 4, sales: 200 });
    } finally {
      await fresh.close();
    }
  });
});

describe("notifications", () => {
  const env = { TELEGRAM_BOT_TOKEN: "123:SECRET", TELEGRAM_CHAT_ID: "42" };
  it("work without Telegram, and nothing is sent anywhere", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await notify(app, { type: "new_order", title: "পরীক্ষা" });
    await app.settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await db.count("SELECT COUNT(*) AS n FROM notifications WHERE title = 'পরীক্ষা'")).toBe(1);
  });
  it("send once through Telegram, retry failures and never store the token", async () => {
    await db.run("DELETE FROM notifications");
    await saveSettings(app, OWNER, "notifications", { telegramEnabled: true });
    const target = makeApp(db, { env });
    let ok = false;
    const fetchMock = vi.fn(async (_url: string, _init: { body: string }) => new Response("{}", { status: ok ? 200 : 500 }));
    vi.stubGlobal("fetch", fetchMock);
    await notify(target, { type: "new_order", title: "নতুন অর্ডার", body: "একটি", link: "/admin/orders/1" });
    await target.settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await telegramStatus(target)).toMatchObject({ hasToken: true, hasChat: true, lastError: "Telegram HTTP 500" });
    ok = true;
    const results = await Promise.all([deliverPending(target), deliverPending(makeApp(db, { env }))]);
    expect(results.reduce((sum, result) => sum + result.sent, 0)).toBe(1);
    await deliverPending(target);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toMatchObject({ chat_id: "42", text: "নতুন অর্ডার\nএকটি\nhttps://shop.test/admin/orders/1" });

    vi.stubGlobal("fetch", async () => { throw new TypeError("connect https://api.telegram.org/bot123:SECRET/sendMessage failed"); });
    await notify(target, { type: "new_order", title: "আরেকটি" });
    await target.settle();
    expect(JSON.stringify(await db.all("SELECT * FROM notification_deliveries"))).not.toContain("SECRET");
  });
  it("respect the owner's choice of which events to send", async () => {
    const fetchMock = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await db.run("DELETE FROM notifications");
    await saveSettings(app, OWNER, "notifications", { lowStock: false });
    const target = makeApp(db, { env });
    await notify(target, { type: "low_stock", title: "কম" });
    await target.settle();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("YouTube sync", () => {
  const env = { YOUTUBE_API_KEY: "KEY" };
  const reply = { items: [{ snippet: { title: "ককাটেল পাখির নতুন ভিডিও", resourceId: { videoId: "NEWVIDEO001" } }, contentDetails: { videoPublishedAt: "2026-12-30T10:00:00Z" } }, { snippet: { title: "পুরোনো", resourceId: { videoId: "hpq7mheBdqk" } }, contentDetails: { videoPublishedAt: "2026-12-08T10:00:00Z" } }] };
  it("is optional", async () => expect(await syncYouTube(app)).toEqual({ ok: false, reason: "no_key" }));
  it("adds only new videos, hidden until the owner agrees, and keeps their edits", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(reply)));
    const before = await db.first("SELECT title_bn FROM videos WHERE youtube_id = 'hpq7mheBdqk'");
    expect(await syncYouTube(makeApp(db, { env }))).toEqual({ ok: true, added: 1, checked: 2 });
    expect(await db.first("SELECT is_visible, source, (SELECT slug FROM topics WHERE id = topic_id) AS topic FROM videos WHERE youtube_id = 'NEWVIDEO001'")).toEqual({ is_visible: 0, source: "api", topic: "cockatiel-care" });
    expect(await db.first("SELECT title_bn FROM videos WHERE youtube_id = 'hpq7mheBdqk'")).toEqual(before);
    vi.stubGlobal("fetch", async () => new Response("quota", { status: 403 }));
    expect(await syncYouTube(makeApp(db, { env }))).toEqual({ ok: false, reason: "request_failed" });
    expect(JSON.stringify(await db.first("SELECT value FROM meta WHERE key = 'youtube_sync'"))).not.toContain("KEY");
  });
  it("guesses a topic or leaves it empty", () => {
    const topics = [{ id: 1, name_bn: "বাজরিগার পালন", name_en: "Budgerigar care" }];
    expect(guessTopic("বাজরিগার কলোনি", topics)).toBe(1);
    expect(guessTopic("অন্য কিছু", topics)).toBeNull();
  });
});

describe("hourly job and backup", () => {
  it("cleans up, sends the evening summary once and survives failures", async () => {
    await saveSettings(app, OWNER, "notifications", { telegramEnabled: false, dailySummary: true });
    const evening = dhakaDayStart(app.now) + 21 * 3_600_000 + 60_000;
    await db.run("INSERT INTO rate_limits (bucket, window_no, hits, expires_at) VALUES ('old', 1, 1, 5)");
    expect(await runHourly(makeApp(db, { now: evening - 3_600_000 * 2 }))).toMatchObject({ summary: "not due", youtube: "off" });
    expect(await runHourly(makeApp(db, { now: evening }))).toMatchObject({ summary: "sent" });
    expect(await runHourly(makeApp(db, { now: evening + 3_600_000 }))).toMatchObject({ summary: "not due" });
    expect(await db.count("SELECT COUNT(*) AS n FROM notifications WHERE type = 'daily_summary'")).toBe(1);
    expect(await db.count("SELECT COUNT(*) AS n FROM rate_limits WHERE bucket = 'old'")).toBe(0);
    expect(await cleanUp(makeApp(db, { now: app.now + 100 * DAY_MS }))).toBeGreaterThan(0);
  });
  it("exports business data without passwords, sessions or tokens", async () => {
    const backup = JSON.stringify(await exportBackup(app, OWNER));
    expect(backup).toContain("নমুনা দানা মিক্স");
    expect(backup).not.toMatch(/password_hash|token_hash|used_setup_token/);
  });
  it("gives the same rows in small pieces, for the browser to join", async () => {
    const whole = await exportBackup(app, OWNER);
    const downloads = () => db.count("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'backup.downloaded'");
    const before = await downloads();
    for (const table of BACKUP_TABLES) {
      const rows: unknown[] = [];
      let after: number | null = 0;
      while (after !== null) {
        const part: BackupPart = (await backupPart(app, OWNER, table, after, 3))!;
        expect(part.rows.length).toBeLessThanOrEqual(3);
        rows.push(...part.rows);
        after = part.next;
      }
      expect(rows, table).toHaveLength(whole.tables[table]!.length);
      expect(rows, table).toEqual(expect.arrayContaining(whole.tables[table]!));
    }
    expect(await downloads(), "one download is one line in the record").toBe(before + 1);
    for (const table of ["admin_users", "admin_sessions", "meta", "orders; DROP TABLE orders", ""]) expect(await backupPart(app, OWNER, table, 0), table).toBeNull();
  });
  it("can be put back even when an order came in while it was being read", async () => {
    const backup = JSON.parse(JSON.stringify(await exportBackup(app, OWNER))) as Backup;
    const orders = backup.tables.orders!;
    const [late, other] = [orders.at(-1)!, orders[0]!];
    backup.tables.orders = orders.slice(0, -1);
    backup.tables.customers = backup.tables.customers!.filter((row) => row.id !== other.customer_id);
    const fresh = await testDatabase();
    try {
      await fresh.db.batch(splitSql(restoreSql(backup)).map((statement) => fresh.db.stmt(statement)));
      expect(await fresh.db.count("SELECT COUNT(*) AS n FROM orders")).toBe(orders.length - 1);
      expect(await fresh.db.count("SELECT COUNT(*) AS n FROM order_items WHERE order_id = ?", late.id as number)).toBe(0);
      expect(await fresh.db.count("SELECT COUNT(*) AS n FROM order_items")).toBe(backup.tables.order_items!.filter((row) => row.order_id !== late.id).length);
      expect(await fresh.db.count("SELECT COUNT(*) AS n FROM orders WHERE id = ? AND customer_id IS NULL AND customer_name <> ''", other.id as number)).toBe(1);
    } finally {
      await fresh.close();
    }
  });
  it("can be put back into a new database, but never over a shop that has orders", async () => {
    const long = `${"দীর্ঘ লেখা, উদ্ধৃতি 'ভেতরে'; সেমিকোলনও। ".repeat(1200)}শেষ`;
    await db.run("UPDATE articles SET body_bn = ? WHERE id = 2", long);
    const backup = JSON.parse(JSON.stringify(await exportBackup(app, OWNER))) as Backup;
    expect(backup.tables.orders!.length).toBeGreaterThan(0);
    const sql = restoreSql(backup);
    const fresh = await testDatabase();
    try {
      await fresh.db.batch(splitSql(sql).map((statement) => fresh.db.stmt(statement)));
      await addOwner(fresh.db);
      const again = await exportBackup(makeApp(fresh.db), OWNER);
      for (const table of ["settings", "products", "product_variants", "customers", "orders", "order_items", "articles", "pages", "reviews", "delivery_zones", "payment_methods"]) {
        const plain = (rows: unknown[] | undefined) => (rows ?? []).map((row) => ({ ...(row as Record<string, unknown>), media_id: null }));
        expect(plain(again.tables[table]), table).toEqual(plain(backup.tables[table]));
      }
      expect(again.tables.order_events!.length).toBe(backup.tables.order_events!.length);
      await expect(fresh.db.batch(splitSql(sql).map((statement) => fresh.db.stmt(statement))), "a second run finds orders and stops").rejects.toThrow(/NOT NULL/);
      expect(await fresh.db.count("SELECT COUNT(*) AS n FROM orders")).toBe(backup.tables.orders!.length);
    } finally {
      await fresh.close();
    }
  });
  it("covers every table except accounts, sessions and working data", async () => {
    const tables = (await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'")).map((row) => row.name);
    const left = tables.filter((table) => !(BACKUP_TABLES as readonly string[]).includes(table));
    expect(left.sort()).toEqual(["admin_sessions", "admin_users", "audit_logs", "d1_migrations", "media_blobs", "meta", "notification_deliveries", "notifications", "order_access", "rate_limits"]);
  });
  it("keeps settings groups separate and valid", async () => {
    await saveSettings(app, OWNER, "contact", { phone: "01700000000" });
    await saveSettings(app, OWNER, "store", { name: "নতুন নাম" });
    const settings = await getSettings(db);
    expect(settings.contact.phone).toBe("01700000000");
    expect(settings.store).toMatchObject({ name: "নতুন নাম", taglineBn: "প্রয়োজন যতটুকু, কিনুন ততটুকু" });
  });
});
