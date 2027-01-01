/**
 * Sample shop for trying things out on your own computer. Every product, price, customer and order here
 * is invented. It goes through the same services as real data, so it also proves that they work.
 */
import type { OrderStatus } from "~/core/order-status";
import type { AdminUser, App } from "~/server/context.server";
import { placeOrder, changeStatus, getOrder, reviewPayment } from "~/server/services/orders.server";
import { saveProduct, type VariantInput } from "~/server/services/products.server";
import { saveArticle, saveSimple, getArticleForEdit } from "~/server/services/content.server";
import { savePaymentMethod, saveSettings } from "~/server/services/settings.server";
import { setReviewStatus, submitReview } from "~/server/services/reviews.server";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

type Size = [bn: string, en: string, price: number, sale: number | null, stock: number];
interface Sample {
  bn: string;
  en: string;
  category: string;
  birds: string[];
  summary: string;
  sizes: Size[];
  featured?: boolean;
  videos?: string[];
}

const PRODUCTS: Sample[] = [
  { bn: "বাজরিগার দানা মিক্স", en: "Budgerigar seed mix", category: "budgerigar-food", birds: ["budgerigar"], summary: "প্রতিদিনের খাবারের জন্য মিশ্র দানা।", sizes: [["২৫০ গ্রাম", "250 g", 60, null, 40], ["৫০০ গ্রাম", "500 g", 115, null, 32], ["১ কেজি", "1 kg", 220, 200, 18]], featured: true, videos: ["Xe1sLZAj2QI", "W_BJqIKm5lA"] },
  { bn: "ককাটেল দানা মিক্স", en: "Cockatiel seed mix", category: "cockatiel-food", birds: ["cockatiel"], summary: "ককাটেলের জন্য মাঝারি দানার মিশ্রণ।", sizes: [["৫০০ গ্রাম", "500 g", 140, null, 25], ["১ কেজি", "1 kg", 270, null, 12]], featured: true, videos: ["Ua617dp8vCI"] },
  { bn: "লাভবার্ড দানা মিক্স", en: "Lovebird seed mix", category: "lovebird-food", birds: ["lovebird"], summary: "লাভবার্ডের পছন্দের দানা একসঙ্গে।", sizes: [["৫০০ গ্রাম", "500 g", 150, null, 4], ["১ কেজি", "1 kg", 290, null, 9]], videos: ["Gipji5yz4Ug"] },
  { bn: "ফিঞ্চ ও ঘুঘুর ছোট দানা", en: "Small seed for finches and doves", category: "finch-dove-food", birds: ["finch-java", "dove-pigeon"], summary: "ছোট ঠোঁটের পাখির জন্য মিহি দানা।", sizes: [["৫০০ গ্রাম", "500 g", 110, null, 22], ["১ কেজি", "1 kg", 210, null, 0]], videos: ["1f9XpOPiX8c"] },
  { bn: "টিয়ার বড় দানা", en: "Large seed for parakeets", category: "parrot-food", birds: ["parakeet"], summary: "বড় ঠোঁটের পাখির জন্য।", sizes: [["১ কেজি", "1 kg", 260, null, 14]], videos: ["r14odEsE6Ys"] },
  { bn: "এগ ফুড, শুকনো", en: "Dry egg food", category: "soft-food", birds: ["budgerigar", "cockatiel", "lovebird", "finch-java"], summary: "সবজির সঙ্গে মিশিয়ে দেওয়ার জন্য।", sizes: [["২০০ গ্রাম", "200 g", 180, 160, 15]], featured: true, videos: ["JXQGZtt5ZI4"] },
  { bn: "হ্যান্ড ফিডিং ফর্মুলা", en: "Hand feeding formula", category: "hand-feeding-formula", birds: ["cockatiel", "lovebird", "parakeet"], summary: "ছোট প্যাক, চামচসহ।", sizes: [["১০০ গ্রাম", "100 g", 220, null, 3]] },
  { bn: "মিনারেল ব্লক", en: "Mineral block", category: "supplements", birds: ["budgerigar", "cockatiel", "lovebird"], summary: "খাঁচায় ঝুলিয়ে রাখা যায়।", sizes: [["১টি", "1 piece", 45, null, 60]], videos: ["khgNW86tcEo"] },
  { bn: "রঙিন মাটির হাঁড়ি", en: "Painted clay nest pot", category: "breeding-products", birds: ["budgerigar"], summary: "সামনে মুখওয়ালা, কলোনিতে ঝোলানোর হুকসহ।", sizes: [["ছোট", "Small", 90, null, 28], ["বড়", "Large", 130, null, 16]], featured: true, videos: ["MqhKoDhXNfU"] },
  { bn: "নারকেলের ছোবড়া", en: "Coconut fibre", category: "nesting-materials", birds: ["finch-java", "dove-pigeon"], summary: "বাসা বানানোর জন্য পরিষ্কার, শুকনো আঁশ।", sizes: [["১০০ গ্রাম", "100 g", 40, null, 35]], videos: ["4pcfdetjLrE"] },
  { bn: "কাঠের দাঁড়, ৩টির সেট", en: "Wooden perches, set of 3", category: "bird-accessories", birds: ["budgerigar", "cockatiel", "lovebird", "finch-java"], summary: "তিন মাপের গোল দাঁড়।", sizes: [["১ সেট", "1 set", 120, 99, 20]] },
  { bn: "নতুন বাজরিগার প্যাকেজ", en: "New budgerigar starter pack", category: "combo-packages", birds: ["budgerigar"], summary: "১ কেজি দানা, একটি হাঁড়ি আর একটি মিনারেল ব্লক।", sizes: [["১ প্যাকেজ", "1 pack", 355, 320, 7]], featured: true },
];

const PEOPLE: Array<[name: string, phone: string, district: string, area: string, address: string]> = [
  ["নমুনা কাস্টমার এক", "01700000001", "dhaka", "মিরপুর", "বাড়ি ১২, রোড ৩"],
  ["নমুনা কাস্টমার দুই", "01700000002", "gazipur", "টঙ্গী", "স্টেশন রোড, হোল্ডিং ৪৫"],
  ["নমুনা কাস্টমার তিন", "01700000003", "cumilla", "কোতোয়ালি", "কান্দিরপাড়, বাসা ৭"],
  ["নমুনা কাস্টমার চার", "01700000004", "rajshahi", "বোয়ালিয়া", "সাহেব বাজার, দোকান ২১"],
  ["নমুনা কাস্টমার পাঁচ", "01700000005", "sylhet", "জিন্দাবাজার", "ব্লক খ, বাসা ৩"],
];

/** Days ago, person, products by position, final state. */
const ORDERS: Array<[days: number, person: number, items: Array<[product: number, size: number, qty: number]>, path: OrderStatus[], pay?: "bkash"]> = [
  [12, 0, [[0, 2, 1], [7, 0, 2]], ["confirmed", "processing", "shipped", "delivered"]],
  [11, 1, [[1, 0, 2]], ["confirmed", "shipped", "delivered"]],
  [9, 2, [[8, 0, 4], [9, 0, 2]], ["confirmed", "processing", "shipped", "delivered"]],
  [8, 3, [[2, 1, 1]], ["cancelled"]],
  [7, 0, [[0, 1, 2], [5, 0, 1]], ["confirmed", "shipped", "delivered"], "bkash"],
  [6, 4, [[11, 0, 1]], ["confirmed", "shipped", "returned"]],
  [5, 1, [[8, 1, 2], [0, 0, 1]], ["confirmed", "processing", "shipped", "delivered"]],
  [3, 2, [[3, 0, 1], [10, 0, 1]], ["confirmed", "processing", "shipped"]],
  [2, 3, [[4, 0, 2]], ["confirmed", "processing"]],
  [1, 4, [[1, 1, 1], [7, 0, 1]], ["confirmed"]],
  [1, 0, [[5, 0, 1]], ["pending"]],
  [0, 1, [[0, 2, 2], [8, 0, 1]], [], "bkash"],
  [0, 2, [[11, 0, 1]], []],
];

/** The stock written beside each sample product is what should be left after the sample orders. */
const sold = (product: number, size: number) =>
  ORDERS.filter(([, , , path]) => !path.includes("cancelled") && !path.includes("returned")).flatMap(([, , items]) => items).filter(([p, s]) => p === product && s === size).reduce((sum, [, , qty]) => sum + qty, 0);

export async function addDemoData(base: Omit<App, "now" | "later">): Promise<string> {
  const { db } = base;
  if (await db.count("SELECT COUNT(*) AS n FROM products")) return "The local database already has products. Run \"npm run demo:reset\" first if you want a fresh sample shop.";
  const start = Date.now();
  const at = (now: number): App => ({ ...base, now, later: () => {} });
  await db.run("INSERT INTO admin_users (id, email, name, password_hash, role, is_active, created_at) VALUES (999, 'demo@example.invalid', 'নমুনা অ্যাডমিন', 'none', 'staff', 0, ?)", start);
  const actor: AdminUser = { id: 999, name: "নমুনা অ্যাডমিন", email: "demo@example.invalid", role: "owner" };
  const setup = at(start - 20 * DAY);

  await saveSimple(setup, actor, "announcements", null, { message_bn: "এটি নমুনা দোকান। পণ্য, দাম, স্টক আর অর্ডার সবই কাল্পনিক।", message_en: "This is a sample shop. Products, prices, stock and orders are all invented." });
  await db.batch([db.stmt("UPDATE delivery_zones SET fee = 60 WHERE is_default = 0"), db.stmt("UPDATE delivery_zones SET fee = 120, free_over = 2000 WHERE is_default = 1")]);
  await saveSettings(setup, actor, "contact", { phone: "01700000000", whatsapp: "01700000000", hoursBn: "নমুনা: প্রতিদিন সকাল ১০টা থেকে রাত ৮টা" });
  await savePaymentMethod(setup, actor, { code: "bkash", name_bn: "bKash", name_en: "bKash", account_number: "01700000000", account_type: "personal", instructions_bn: "", instructions_en: "", requires_reference: true, is_enabled: true });
  await saveSimple(setup, actor, "banners", null, { title_bn: "নতুন বাজরিগার আনছেন?", title_en: "Bringing home a budgerigar?", text_bn: "শুরুর যা যা লাগে, এক প্যাকেজে।", text_en: "Everything for the first weeks in one pack.", button_bn: "প্যাকেজ দেখুন", button_en: "See the pack", href: "/product/new-budgerigar-starter-pack", tone: "millet" });
  await saveSimple(setup, actor, "banners", null, { title_bn: "শীতে পাখির যত্ন", title_en: "Winter care", text_bn: "ঘর গরম রাখুন, নিরাপদে।", text_en: "Keep the bird room warm, safely.", button_bn: "গাইড পড়ুন", button_en: "Read the guide", href: "/guides/winter-bird-room-safety", tone: "sky" });

  const id = async (table: string, column: string, value: string) => (await db.first<{ id: number }>(`SELECT id FROM ${table} WHERE ${column} = ?`, value))?.id ?? 0;
  const variants: number[][] = [];
  for (const [index, sample] of PRODUCTS.entries()) {
    const sizes: VariantInput[] = sample.sizes.map(([labelBn, labelEn, price, salePrice, stock], position) => ({ id: null, sku: `DEMO-${index + 1}${String.fromCharCode(65 + position)}`, labelBn, labelEn, price, salePrice, stock: stock + sold(index, position), stockWas: null, lowStockThreshold: 5, isActive: true }));
    const result = await saveProduct(at(start - (18 - index) * DAY), actor, {
      id: null, slug: "", nameBn: sample.bn, nameEn: sample.en, summaryBn: sample.summary, summaryEn: "", categoryId: await id("categories", "slug", sample.category), status: "published", isFeatured: sample.featured ?? false,
      descriptionBn: "এটি একটি **নমুনা পণ্য**। আসল পণ্যের বিবরণ এখানে লিখুন: কী আছে, কীভাবে রাখতে হয়, কার জন্য ভালো।", descriptionEn: "This is a **sample product**. Write the real description here.", ingredientsBn: "", ingredientsEn: "", ingredientsVerified: false,
      usageBn: "", usageEn: "", usageVerified: false, speciesVerified: true, seoTitle: "", seoDescription: "", speciesIds: await Promise.all(sample.birds.map((slug) => id("species", "slug", slug))), mediaIds: [], relatedIds: [],
      videoIds: await Promise.all((sample.videos ?? []).map((video) => id("videos", "youtube_id", video))), articleIds: [], variants: sizes,
    });
    if (!result.ok) throw new Error(`${sample.en}: ${result.message}`);
    variants.push((await db.all<{ id: number }>("SELECT id FROM product_variants WHERE product_id = ? ORDER BY sort_order", result.id)).map((row) => row.id));
  }

  for (const [index, slug] of ["new-bird-first-weeks", "beyond-seeds-balanced-diet", "winter-bird-room-safety", "cage-cleaning-routine"].entries()) {
    const draft = await getArticleForEdit(setup, await id("articles", "slug", slug));
    if (!draft) continue;
    const { article } = draft;
    await saveArticle(at(start - (index + 1) * DAY), actor, {
      id: article.id, kind: article.kind, slug, titleBn: article.title_bn, titleEn: article.title_en, excerptBn: article.excerpt_bn, excerptEn: article.excerpt_en, bodyBn: article.body_bn, bodyEn: article.body_en, topicId: article.topic_id, mediaId: null,
      status: "published", reviewStatus: "needs_review", sources: article.sources, seoTitle: "", seoDescription: "", productIds: slug === "beyond-seeds-balanced-diet" ? [1, 6, 8] : slug === "new-bird-first-weeks" ? [12, 11] : [], videoIds: draft.videoIds,
    });
  }

  for (const [index, [days, person, items, path, pay]] of ORDERS.entries()) {
    const placed = start - days * DAY - (index % 5) * HOUR - 20 * 60_000;
    const [name, phone, district, area, address] = PEOPLE[person]!;
    const lines = items.map(([product, size, qty]) => ({ variantId: variants[product]![size]!, qty, seenPrice: 0 }));
    const result = await placeOrder(at(placed), { lines, customer: { name, phone, district, area, address, note: "" }, paymentMethod: pay ?? "cod", payment: pay ? { sender: phone, reference: `SAMPLE${1000 + index}` } : null, idempotencyKey: `demo-order-${index}`, locale: "bn", expectedTotal: null, source: "web", accessTokenHash: null });
    if (!result.ok) throw new Error(`Order ${index}: ${result.problem}`);
    let when = placed;
    for (const [step, to] of path.entries()) {
      when = Math.min(start - 60_000 * (path.length - step), when + (to === "delivered" ? 40 : 6) * HOUR);
      if (pay && step === 0) {
        const detail = await getOrder(at(when), { id: result.orderId });
        await reviewPayment(at(when), actor, { paymentId: detail!.payments[0]!.id, accept: true, amount: detail!.order.total, note: "" });
      }
      await changeStatus(at(when), actor, { orderId: result.orderId, to, reason: to === "cancelled" ? "নমুনা: ফোনে পাওয়া যায়নি" : to === "returned" ? "নমুনা: পার্সেল নেননি" : "", courierName: to === "shipped" ? "নমুনা কুরিয়ার" : undefined, trackingCode: to === "shipped" ? `DEMO${7000 + index}` : undefined, restock: true });
    }
    if (index === 0 || index === 2) {
      const first = await db.first<{ product_id: number }>("SELECT product_id FROM order_items WHERE order_id = ? ORDER BY id LIMIT 1", result.orderId);
      await submitReview(at(when + HOUR), { orderId: result.orderId, productId: first!.product_id, rating: index === 0 ? 5 : 4, body: index === 0 ? "নমুনা মতামত: দানা পরিষ্কার ছিল, প্যাকেটও ভালো।" : "নমুনা মতামত: হাঁড়ি মজবুত, রংও সুন্দর।" });
      if (index === 0) await setReviewStatus(at(when + 2 * HOUR), actor, (await db.first<{ id: number }>("SELECT MAX(id) AS id FROM reviews"))!.id, "approved");
    }
  }
  await db.run("DELETE FROM notifications WHERE created_at < ?", start - 2 * DAY);
  return `Added ${PRODUCTS.length} sample products and ${ORDERS.length} sample orders to the local database.`;
}
