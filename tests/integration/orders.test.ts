import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Db } from "~/server/db.server";
import * as orders from "~/server/services/orders.server";
import { savePaymentMethod, saveSettings } from "~/server/services/settings.server";
import { addOwner, addProduct, makeApp, OWNER, setFees, stockOf, type TestApp, testDatabase, variant } from "./helpers";

let db: Db;
let app: TestApp;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await testDatabase());
  app = makeApp(db);
  await addOwner(db);
  await setFees(db);
  for (const code of ["bkash", "nagad"]) {
    await savePaymentMethod(app, OWNER, { code, name_bn: code, name_en: code, account_number: "01700000000", account_type: "personal", instructions_bn: "", instructions_en: "", requires_reference: true, is_enabled: true });
  }
});
afterAll(() => close());

let keyCount = 0;
const request = (variantId: number, values: Partial<orders.OrderRequest> & { qty?: number } = {}): orders.OrderRequest => {
  const { qty = 1, ...rest } = values;
  return {
    lines: [{ variantId, qty, seenPrice: 200 }],
    customer: { name: "রহিম উদ্দিন", phone: "01712345678", district: "dhaka", area: "মিরপুর", address: "বাড়ি ১, রোড ২", note: "" },
    paymentMethod: "cod", payment: null, idempotencyKey: `test-key-${(keyCount += 1)}`, locale: "bn", expectedTotal: null, source: "web", accessTokenHash: null, ...rest,
  };
};
const place = async (input: orders.OrderRequest, target: TestApp = app) => {
  const result = await orders.placeOrder(target, input);
  if (!result.ok) throw new Error(`Order refused: ${result.problem}`);
  return result;
};

describe("placing an order", () => {
  it("calculates everything on the server and records it", async () => {
    const product = await addProduct(app, { variants: [variant({ price: 250, salePrice: 200, stock: 5 })] });
    const id = product.variants[0]!.id;
    const { orderId, orderNo } = await place(request(id, { qty: 3, expectedTotal: 660 }));
    expect(orderNo).toMatch(/^BV-\d{4}-\d{4}$/);
    const detail = (await orders.getOrder(app, { id: orderId }))!;
    expect(detail.order).toMatchObject({ subtotal: 600, delivery_fee: 60, discount: 0, total: 660, status: "new", payment_status: "unpaid", stock_state: "deducted" });
    expect(detail.items[0]).toMatchObject({ unit_price: 200, qty: 3, line_total: 600, product_name: "নমুনা দানা মিক্স", variant_label: "৫০০ গ্রাম" });
    expect(detail.due).toBe(660);
    expect(await stockOf(db, id)).toBe(2);
    expect(await db.first("SELECT delta, balance_after, reason FROM inventory_movements WHERE order_id = ?", orderId)).toEqual({ delta: -3, balance_after: 2, reason: "sale" });
    expect(await db.count("SELECT COUNT(*) AS n FROM customers WHERE phone = '01712345678'")).toBe(1);
    expect(await db.count("SELECT COUNT(*) AS n FROM notifications WHERE type = 'new_order' AND title LIKE ?", `%${orderNo}%`)).toBe(1);
  });

  it("refuses a total the browser made up, and saves nothing", async () => {
    const id = (await addProduct(app)).variants[0]!.id;
    const before = await db.count("SELECT COUNT(*) AS n FROM orders");
    expect(await orders.placeOrder(app, request(id, { expectedTotal: 1 }))).toEqual({ ok: false, problem: "changed" });
    expect(await db.count("SELECT COUNT(*) AS n FROM orders")).toBe(before);
    expect(await stockOf(db, id)).toBe(10);
  });

  it("returns the same order when the form is sent twice, one after another or at once", async () => {
    const id = (await addProduct(app, { variants: [variant({ stock: 10 })] })).variants[0]!.id;
    const same = request(id, { qty: 2 });
    const first = await place(same);
    const second = await place(same);
    expect(second).toMatchObject({ orderNo: first.orderNo, repeated: true });
    expect(await stockOf(db, id)).toBe(8);

    const burst = request(id, { qty: 1 });
    const results = await Promise.all(Array.from({ length: 6 }, () => orders.placeOrder(makeApp(db), burst)));
    expect(new Set(results.map((result) => result.ok && result.orderNo)).size).toBe(1);
    expect(await stockOf(db, id)).toBe(7);
  });

  it("never sells more than there is, however many people press at once", async () => {
    const id = (await addProduct(app, { variants: [variant({ stock: 3 })] })).variants[0]!.id;
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => orders.placeOrder(makeApp(db, { ip: `198.51.100.${i}` }), request(id))));
    expect(results.filter((result) => result.ok)).toHaveLength(3);
    expect(results.filter((result) => !result.ok && result.problem === "changed")).toHaveLength(9);
    expect(await stockOf(db, id)).toBe(0);
    const sum = await db.first<{ s: number }>("SELECT SUM(delta) AS s FROM inventory_movements WHERE variant_id = ?", id);
    expect(sum!.s).toBe(0);
  });

  it("undoes the whole order when only one of several items runs out", async () => {
    const a = (await addProduct(app, { variants: [variant({ stock: 5 })] })).variants[0]!.id;
    const b = (await addProduct(app, { variants: [variant({ stock: 1 })] })).variants[0]!.id;
    class RacingDb extends Db {
      override async batch(statements: Parameters<Db["batch"]>[0]) {
        await super.batch([this.stmt("UPDATE product_variants SET stock_qty = 0 WHERE id = ?", b)]);
        return super.batch(statements);
      }
    }
    const racing = makeApp(new RacingDb(db.d1));
    const input = request(a, { lines: [{ variantId: a, qty: 2, seenPrice: 200 }, { variantId: b, qty: 1, seenPrice: 200 }] });
    expect(await orders.placeOrder(racing, input)).toEqual({ ok: false, problem: "changed" });
    expect(await stockOf(db, a)).toBe(5);
    expect(await db.count("SELECT COUNT(*) AS n FROM orders WHERE idempotency_key = ?", input.idempotencyKey)).toBe(0);
  });

  it.each([
    ["the price changes", "UPDATE product_variants SET price = 999 WHERE id = ?"],
    ["the size is switched off", "UPDATE product_variants SET is_active = 0 WHERE id = ?"],
    ["the product is unpublished", "UPDATE products SET status = 'draft' WHERE id = (SELECT product_id FROM product_variants WHERE id = ?)"],
  ])("stops when %s between the check and the save", async (_, sql) => {
    const id = (await addProduct(app)).variants[0]!.id;
    class RacingDb extends Db {
      override async batch(statements: Parameters<Db["batch"]>[0]) {
        await super.batch([this.stmt(sql, id)]);
        return super.batch(statements);
      }
    }
    const racing = makeApp(new RacingDb(db.d1));
    expect(await orders.placeOrder(racing, request(id))).toEqual({ ok: false, problem: "changed" });
    expect(await stockOf(db, id)).toBe(10);
  });

  it("does not quietly shrink the order when stock is short", async () => {
    const id = (await addProduct(app, { variants: [variant({ stock: 2 })] })).variants[0]!.id;
    expect(await orders.placeOrder(app, request(id, { qty: 5 }))).toEqual({ ok: false, problem: "changed" });
    expect(await orders.placeOrder(app, request(999_999))).toEqual({ ok: false, problem: "empty" });
  });

  it("follows the owner's shop rules", async () => {
    const id = (await addProduct(app)).variants[0]!.id;
    await saveSettings(app, OWNER, "checkout", { isOpen: false });
    expect(await orders.placeOrder(app, request(id))).toMatchObject({ problem: "closed" });
    await saveSettings(app, OWNER, "checkout", { isOpen: true, minOrder: 500 });
    expect(await orders.placeOrder(app, request(id))).toMatchObject({ problem: "min_order" });
    await saveSettings(app, OWNER, "checkout", { minOrder: 0 });
    expect(await orders.placeOrder(app, request(id, { paymentMethod: "card" }))).toMatchObject({ problem: "bad_payment" });
    expect(await orders.placeOrder(app, request(id, { customer: { ...request(id).customer, district: "atlantis" } }))).toMatchObject({ problem: "no_delivery" });
  });

  it("closes a zone that has no delivery charge and applies free delivery at the limit", async () => {
    const id = (await addProduct(app, { variants: [variant({ price: 500, stock: 20 })] })).variants[0]!.id;
    const outside = { ...request(id).customer, district: "sylhet" };
    await db.run("UPDATE delivery_zones SET fee = NULL WHERE is_default = 1");
    expect(await orders.placeOrder(app, request(id, { customer: outside }))).toMatchObject({ problem: "no_delivery" });
    await db.run("UPDATE delivery_zones SET fee = 120, free_over = 1000 WHERE is_default = 1");
    const paid = await place(request(id, { customer: outside, qty: 1 }));
    const free = await place(request(id, { customer: outside, qty: 2 }));
    expect((await orders.getOrder(app, { id: paid.orderId }))!.order.delivery_fee).toBe(120);
    expect((await orders.getOrder(app, { id: free.orderId }))!.order.delivery_fee).toBe(0);
    await db.run("UPDATE delivery_zones SET free_over = NULL");
  });

  it("warns once when stock crosses the warning level, and again at zero", async () => {
    const product = await addProduct(app, { nameBn: "সতর্কতা পরীক্ষা", variants: [variant({ stock: 4, lowStockThreshold: 2 })] });
    const id = product.variants[0]!.id;
    const alerts = () => db.all<{ type: string }>("SELECT type FROM notifications WHERE title LIKE '%সতর্কতা পরীক্ষা' ORDER BY id");
    await place(request(id));
    expect(await alerts()).toEqual([]);
    await place(request(id));
    expect(await alerts()).toEqual([{ type: "low_stock" }]);
    await place(request(id));
    expect(await alerts()).toHaveLength(1);
    await place(request(id));
    expect((await alerts()).map((row) => row.type)).toEqual(["low_stock", "out_of_stock"]);
  });

  it("lets the owner take a phone order with their own charge and discount", async () => {
    const id = (await addProduct(app)).variants[0]!.id;
    const { orderId } = await place(request(id, { qty: 2, source: "admin", adminTerms: { actor: OWNER, discount: 50, deliveryFee: 30 } }));
    expect((await orders.getOrder(app, { id: orderId }))!.order).toMatchObject({ source: "admin", subtotal: 400, discount: 50, delivery_fee: 30, total: 380 });
  });
});

describe("order workflow", () => {
  let id: number;
  beforeEach(async () => {
    id = (await addProduct(app)).variants[0]!.id;
  });

  it("gives stock back exactly once when an order is cancelled", async () => {
    const { orderId } = await place(request(id, { qty: 4 }));
    expect(await stockOf(db, id)).toBe(6);
    const results = await Promise.all([1, 2, 3].map(() => orders.changeStatus(makeApp(db), OWNER, { orderId, to: "cancelled", reason: "পরীক্ষা" })));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await stockOf(db, id)).toBe(10);
    expect(await orders.changeStatus(app, OWNER, { orderId, to: "cancelled" })).toEqual({ ok: false, reason: "not_allowed" });
    expect(await stockOf(db, id)).toBe(10);
  });

  it("lets only one of two admins win, and keeps stock right either way", async () => {
    const { orderId } = await place(request(id, { qty: 1 }));
    await orders.changeStatus(app, OWNER, { orderId, to: "confirmed" });
    const [shipped, cancelled] = await Promise.all([
      orders.changeStatus(makeApp(db), OWNER, { orderId, to: "shipped" }),
      orders.changeStatus(makeApp(db), OWNER, { orderId, to: "cancelled" }),
    ]);
    expect([shipped.ok, cancelled.ok].filter(Boolean)).toHaveLength(1);
    expect(await stockOf(db, id)).toBe(cancelled.ok ? 10 : 9);
  });

  it("refuses to jump over steps", async () => {
    const { orderId } = await place(request(id));
    expect(await orders.changeStatus(app, OWNER, { orderId, to: "delivered" })).toEqual({ ok: false, reason: "not_allowed" });
    expect(await orders.changeStatus(app, OWNER, { orderId: 987654, to: "confirmed" })).toEqual({ ok: false, reason: "missing" });
  });

  it("records the full path, and counts cash on delivery as paid at the door", async () => {
    const { orderId } = await place(request(id));
    for (const to of ["confirmed", "processing"] as const) expect(await orders.changeStatus(app, OWNER, { orderId, to })).toEqual({ ok: true });
    await orders.changeStatus(app, OWNER, { orderId, to: "shipped", courierName: "পরীক্ষা কুরিয়ার", trackingCode: "TRK1" });
    await orders.changeStatus(app, OWNER, { orderId, to: "delivered" });
    const detail = (await orders.getOrder(app, { id: orderId }))!;
    expect(detail.events.filter((event) => event.type === "status").map((event) => event.to_status)).toEqual(["new", "confirmed", "processing", "shipped", "delivered"]);
    expect(detail.order).toMatchObject({ status: "delivered", payment_status: "paid", courier_name: "পরীক্ষা কুরিয়ার", tracking_code: "TRK1" });
    expect(detail.order.delivered_at).not.toBeNull();
    expect(detail.due).toBe(0);
  });

  it("restocks a returned parcel only when the owner says so", async () => {
    const one = await place(request(id, { qty: 2 }));
    const two = await place(request(id, { qty: 3 }));
    for (const { orderId } of [one, two]) for (const to of ["confirmed", "shipped"] as const) await orders.changeStatus(app, OWNER, { orderId, to });
    await orders.changeStatus(app, OWNER, { orderId: one.orderId, to: "returned", restock: false });
    expect(await stockOf(db, id)).toBe(5);
    await orders.changeStatus(app, OWNER, { orderId: two.orderId, to: "returned", restock: true });
    expect(await stockOf(db, id)).toBe(8);
  });

  it("edits address and charges before shipping but not after", async () => {
    const { orderId } = await place(request(id));
    const edit = { orderId, name: "করিম", phone: "01812345678", district: "sylhet", area: "", address: "নতুন ঠিকানা", note: "", discount: 20, deliveryFee: 100 };
    expect(await orders.editOrder(app, OWNER, edit)).toEqual({ ok: true });
    expect((await orders.getOrder(app, { id: orderId }))!.order).toMatchObject({ customer_name: "করিম", total: 280, discount: 20, delivery_fee: 100 });
    for (const to of ["confirmed", "shipped"] as const) await orders.changeStatus(app, OWNER, { orderId, to });
    expect(await orders.editOrder(app, OWNER, edit)).toEqual({ ok: false, reason: "not_allowed" });
  });

  it("moves many orders at once and skips the ones that cannot move", async () => {
    const a = await place(request(id));
    const b = await place(request(id));
    await orders.changeStatus(app, OWNER, { orderId: b.orderId, to: "cancelled" });
    expect(await orders.changeStatusMany(app, OWNER, [a.orderId, b.orderId], "confirmed")).toEqual({ moved: 1, skipped: 1 });
  });
});

describe("bKash and Nagad payments", () => {
  let id: number;
  beforeAll(async () => {
    id = (await addProduct(app, { variants: [variant({ stock: 50 })] })).variants[0]!.id;
  });
  const bkash = (reference: string) => request(id, { paymentMethod: "bkash", payment: { sender: "01811111111", reference } });

  it("asks for a reference and never treats it as paid by itself", async () => {
    expect(await orders.placeOrder(app, bkash(""))).toMatchObject({ problem: "reference_needed" });
    const { orderId } = await place(bkash("9ab c12-xyz9"));
    const detail = (await orders.getOrder(app, { id: orderId }))!;
    expect(detail.order.payment_status).toBe("submitted");
    expect(detail.payments[0]).toMatchObject({ reference: "9ABC12XYZ9", status: "submitted", amount: 260 });
    expect(detail.paid).toBe(0);
  });

  it("refuses a transaction ID that already backs another order", async () => {
    await place(bkash("DUPLICATE1"));
    expect(await orders.placeOrder(app, bkash("duplicate1"))).toEqual({ ok: false, problem: "reference_used" });
  });

  it("verifies or rejects once, and lets the customer try again after a rejection", async () => {
    const { orderId } = await place(bkash("FIRSTTRY01"));
    const payment = (await orders.getOrder(app, { id: orderId }))!.payments[0]!;
    expect(await orders.reviewPayment(app, OWNER, { paymentId: payment.id, accept: false, amount: 0, note: "মেলেনি" })).toEqual({ ok: true });
    expect(await orders.reviewPayment(app, OWNER, { paymentId: payment.id, accept: true, amount: 260, note: "" })).toEqual({ ok: false, reason: "handled" });
    expect((await orders.getOrder(app, { id: orderId }))!.order.payment_status).toBe("rejected");

    expect(await orders.submitPayment(app, { orderId, sender: "01811111111", reference: "SECONDTRY1" })).toEqual({ ok: true });
    expect(await orders.submitPayment(app, { orderId, sender: "", reference: "THIRDTRY01" })).toEqual({ ok: false, reason: "handled" });
    const second = (await orders.getOrder(app, { id: orderId }))!.payments[1]!;
    await orders.reviewPayment(app, OWNER, { paymentId: second.id, accept: true, amount: 260, note: "" });
    expect((await orders.getOrder(app, { id: orderId }))!.order.payment_status).toBe("paid");
  });

  it("keeps the rest due after a part payment", async () => {
    const { orderId } = await place(bkash("PARTIAL001"));
    const payment = (await orders.getOrder(app, { id: orderId }))!.payments[0]!;
    await orders.reviewPayment(app, OWNER, { paymentId: payment.id, accept: true, amount: 100, note: "" });
    expect(await orders.getOrder(app, { id: orderId })).toMatchObject({ paid: 100, due: 160, order: { payment_status: "unpaid" } });
    await orders.recordPayment(app, OWNER, { orderId, method: "nagad", amount: 160, reference: "", note: "" });
    expect(await orders.getOrder(app, { id: orderId })).toMatchObject({ due: 0, order: { payment_status: "paid" } });
  });

  it("prints the amount that is really left to collect on every invoice", async () => {
    const part = await place(bkash("PRINT00001"));
    const unchecked = await place(bkash("PRINT00002"));
    const [payment] = (await orders.getOrder(app, { id: part.orderId }))!.payments;
    await orders.reviewPayment(app, OWNER, { paymentId: payment!.id, accept: true, amount: 100, note: "" });
    const invoices = await orders.getOrdersForPrint(app, [unchecked.orderId, 999_999, part.orderId]);
    expect(invoices.map((invoice) => [invoice.order.id, invoice.paid, invoice.due, invoice.methodName])).toEqual([[part.orderId, 100, 160, "bkash"], [unchecked.orderId, 0, 260, "bkash"]]);
    for (const { order, items } of invoices) expect(items.map((item) => item.order_id)).toEqual([order.id]);
    expect(await orders.getOrdersForPrint(app, [])).toEqual([]);
  });

  it("offers a refund mark only for paid orders that were cancelled", async () => {
    const { orderId } = await place(bkash("REFUND0001"));
    expect(await orders.markRefunded(app, OWNER, orderId)).toEqual({ ok: false, reason: "not_allowed" });
    const payment = (await orders.getOrder(app, { id: orderId }))!.payments[0]!;
    await orders.reviewPayment(app, OWNER, { paymentId: payment.id, accept: true, amount: 260, note: "" });
    await orders.changeStatus(app, OWNER, { orderId, to: "cancelled" });
    expect(await orders.markRefunded(app, OWNER, orderId)).toEqual({ ok: true });
    expect((await orders.getOrder(app, { id: orderId }))!.order.payment_status).toBe("refunded");
  });
});

describe("who may see an order", () => {
  const visit = (cookie = "") => new Request("https://shop.test/track", { headers: cookie ? { Cookie: cookie } : {} });
  const cookieFrom = (setCookie: string) => setCookie.split(";")[0]!;

  it("opens only for the browser that ordered, or with number and phone together", async () => {
    const id = (await addProduct(app)).variants[0]!.id;
    const mine = await orders.browserToken(visit());
    const { orderNo } = await place(request(id, { accessTokenHash: mine.hash }));
    expect(await orders.getOwnOrder(app, visit(cookieFrom(mine.setCookie)), orderNo)).not.toBeNull();
    expect(await orders.getOwnOrder(app, visit(), orderNo)).toBeNull();
    const stranger = await orders.browserToken(visit());
    expect(await orders.getOwnOrder(app, visit(cookieFrom(stranger.setCookie)), orderNo)).toBeNull();

    const fresh = makeApp(db, { ip: "192.0.2.10" });
    expect(await orders.lookupOrder(fresh, visit(), orderNo, "01999999999")).toEqual({ ok: false, reason: "not_found" });
    expect(await orders.lookupOrder(fresh, visit(), "BV-0000-0000", "01712345678")).toEqual({ ok: false, reason: "not_found" });
    const found = await orders.lookupOrder(fresh, visit(), orderNo.replace(/\D/g, ""), "+880 1712 345678");
    expect(found).toMatchObject({ ok: true, orderNo });
    if (found.ok) {
      expect(found.setCookie).toMatch(/^__Host-bov_orders=[a-f0-9]{64}; Path=\/; Max-Age=\d+; SameSite=Lax; HttpOnly; Secure$/);
      expect(await orders.getOwnOrder(app, visit(cookieFrom(found.setCookie)), orderNo)).not.toBeNull();
    }
  });

  it("slows down guessing, by address and by order", async () => {
    const id = (await addProduct(app)).variants[0]!.id;
    const { orderNo } = await place(request(id));
    const attacker = makeApp(db, { ip: "192.0.2.66" });
    const answers = [];
    for (let i = 0; i < 61; i += 1) answers.push(await orders.lookupOrder(attacker, visit(), `BV-1111-${1000 + i}`, "01712345678"));
    expect(answers.at(-1)).toEqual({ ok: false, reason: "slow_down" });
    const many = await Promise.all(Array.from({ length: 12 }, (_, i) => orders.lookupOrder(makeApp(db, { ip: `192.0.2.${100 + i}` }), visit(), orderNo, "01999999999")));
    expect(many.some((answer) => !answer.ok && answer.reason === "slow_down")).toBe(true);
  });
});

describe("finding orders", () => {
  it("searches by number, phone or name, with Bengali digits too", async () => {
    const id = (await addProduct(app)).variants[0]!.id;
    const { orderNo } = await place(request(id, { customer: { ...request(id).customer, name: "সুমাইয়া আক্তার", phone: "01987654321" } }));
    const find = async (query: string) => (await orders.listOrders(app, { query }, 1, 20)).rows.map((row) => row.order_no);
    expect(await find("০১৯৮৭৬৫৪৩২১")).toEqual([orderNo]);
    expect(await find("+8801987654321")).toEqual([orderNo]);
    expect(await find("সুমাইয়া")).toEqual([orderNo]);
    expect(await find(orderNo)).toContain(orderNo);
    expect(await find("' OR 1=1 --")).toEqual([]);
    expect((await orders.listOrders(app, { status: "cancelled" }, 1, 50)).rows.every((row) => row.status === "cancelled")).toBe(true);
  });
});
