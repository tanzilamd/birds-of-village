/**
 * npm run manuals:pictures   takes the screenshots in docs/images again, from a sample shop of its own.
 *
 * Run it after changing how the dashboard looks. Your local shop in .wrangler/state is never touched.
 * Set CHROME_PATH to use an installed browser, or run `npx playwright install chromium` once.
 */
import { chromium } from "@playwright/test";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

const PORT = 4185;
const BASE = `http://localhost:${PORT}`;
const OUT = "docs/images";
const STATE = ".wrangler/manuals";
const TOKEN = "manual-pictures-token-123";
const OWNER = { name: "মালিক", email: "owner@example.test", password: "Pakhir-Hari-2027" };
const env = { ...process.env, BOV_STATE_DIR: STATE };
const shell = process.platform === "win32";

const run = (command, args) => {
  const { status } = spawnSync(command, args, { env, stdio: ["ignore", "ignore", "inherit"], shell });
  if (status !== 0) throw new Error(`${command} ${args.join(" ")} failed`);
};

rmSync(STATE, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
run("node", ["scripts/demo.mjs"]);
run("npx", ["react-router", "build"]);
writeFileSync("build/server/.dev.vars", `ADMIN_SETUP_TOKEN=${TOKEN}\n`);
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort", "--bypass-lock"], { env, stdio: "ignore", shell, detached: !shell });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: process.env.CHROME_PATH ? ["--no-sandbox"] : [] });

/** Draws a numbered ring around each element, the way the manuals refer to them. */
async function mark(page, targets) {
  const boxes = [];
  for (const [index, target] of targets.entries()) {
    const box = await target.first().boundingBox();
    if (!box) throw new Error(`Nothing to mark at number ${index + 1} on ${page.url()}`);
    boxes.push({ ...box, label: "১২৩৪৫৬৭৮৯"[index] });
  }
  await page.evaluate((list) => {
    const layer = document.createElement("div");
    layer.id = "marks";
    layer.style.cssText = "position:fixed;inset:0;z-index:99999;pointer-events:none";
    for (const { x, y, width, height, label } of list) {
      const ring = document.createElement("div");
      ring.style.cssText = `position:absolute;left:${Math.max(2, x - 4)}px;top:${y - 4}px;width:${Math.min(width + 8, innerWidth - Math.max(2, x - 4) - 3)}px;height:${height + 8}px;border:2.5px solid #b23f1b;border-radius:12px`;
      const dot = document.createElement("div");
      dot.textContent = label;
      // On the right, because every label starts on the left.
      dot.style.cssText = `position:absolute;left:${Math.min(innerWidth - 31, x + width - 13)}px;top:${Math.max(3, y - 17)}px;width:27px;height:27px;border-radius:50%;background:#b23f1b;color:#fff;font:600 17px/28px "Hind Siliguri",sans-serif;text-align:center;box-shadow:0 0 0 2px #fff`;
      layer.append(ring, dot);
    }
    document.body.append(layer);
  }, boxes);
}

/** Opens a page, prepares it, marks what matters and saves the picture. */
async function picture(page, name, path, { before, marks, top, height } = {}) {
  const size = page.viewportSize();
  if (height) await page.setViewportSize({ width: size.width, height });
  if (path) await page.goto(BASE + path, { waitUntil: "networkidle" });
  await page.evaluate(() => document.getElementById("marks")?.remove());
  if (before) await before(page);
  if (top) {
    const box = await top(page).first().boundingBox();
    await page.evaluate((y) => window.scrollBy({ top: y - 84, behavior: "instant" }), box.y);
  }
  await page.waitForTimeout(350);
  if (marks) await mark(page, marks(page));
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: "jpeg", quality: 80 });
  if (height) await page.setViewportSize(size);
  console.log(name);
}

async function open(options) {
  const context = await browser.newContext({ locale: "bn-BD", timezoneId: "Asia/Dhaka", ...options });
  // The pictures must not depend on YouTube being reachable.
  await context.route(/ytimg\.com|youtube(-nocookie)?\.com/, (route) => route.fulfill({ contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg' width='16' height='9'><rect width='16' height='9' fill='#3d5a4c'/></svg>" }));
  return context.newPage();
}
const PHONE = { viewport: { width: 390, height: 760 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1240, height: 800 }, deviceScaleFactor: 1.25 };

const section = (page, title) => page.locator("section", { has: page.getByRole("heading", { name: title, exact: true }) });
const field = (page, label, exact = true) => page.getByLabel(label, { exact });
const button = (page, name) => page.getByRole("button", { name, exact: true });
/** A labelled field together with its label. */
const labelled = (page, label) => page.locator("main div", { has: page.locator("label", { hasText: label }) }).filter({ has: page.locator("input, select, textarea") }).last();

try {
  for (let attempt = 0; ; attempt += 1) {
    if (await fetch(`${BASE}/api/health`).then((response) => response.ok, () => false)) break;
    if (attempt > 100) throw new Error("The preview server did not start");
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  // --- First sign-in ---------------------------------------------------------
  const phone = await open(PHONE);
  await picture(phone, "setup", "/admin/setup", { height: 860, marks: (page) => [field(page, "সেটআপ টোকেন"), field(page, "ইমেইল"), field(page, "নতুন পাসওয়ার্ড"), button(page, "অ্যাকাউন্ট বানান")] });
  await field(phone, "সেটআপ টোকেন").fill(TOKEN);
  await field(phone, "আপনার নাম").fill(OWNER.name);
  await field(phone, "ইমেইল").fill(OWNER.email);
  await field(phone, "নতুন পাসওয়ার্ড").fill(OWNER.password);
  await field(phone, "পাসওয়ার্ড আবার লিখুন").fill(OWNER.password);
  await button(phone, "অ্যাকাউন্ট বানান").click();
  await phone.waitForURL(/\/admin$/);
  const signedIn = await phone.context().storageState();
  const visitor = await open(PHONE);
  await picture(visitor, "login", "/admin/login", { height: 640 });

  // --- Daily work ------------------------------------------------------------
  await picture(phone, "dashboard", "/admin", { before: (page) => page.evaluate(() => window.scrollTo(0, 0)), top: (page) => page.getByRole("heading", { name: "এখন যা করতে হবে" }), marks: (page) => [section(page, "এখন যা করতে হবে"), page.getByRole("link", { name: /নোটিফিকেশন/ }), page.locator("nav[aria-label='মেনু']").last()] });
  await picture(phone, "menu", "/admin", { before: (page) => page.getByText("সব মেনু").click() });
  await picture(phone, "orders", "/admin/orders", { marks: (page) => [page.locator("main nav").first(), page.locator("main form[role=search]"), page.locator("main a[href^='/admin/orders/BV-']").first()] });

  const orderWith = async (status) => {
    await phone.goto(`${BASE}/admin/orders?status=${status}`, { waitUntil: "networkidle" });
    return phone.locator("main a[href^='/admin/orders/BV-']").first().getAttribute("href");
  };
  const waiting = "/admin/payments";
  const newOrder = await orderWith("new");
  await picture(phone, "order-next", await orderWith("pending"), { marks: (page) => [section(page, "পরের কাজ")] });
  await picture(phone, "order-cancel", null, { before: (page) => button(page, "অর্ডার বাতিল করুন").click() });
  await picture(phone, "order-message", await orderWith("confirmed"), { height: 700, top: (page) => section(page, "কাস্টমারকে মেসেজ"), marks: (page) => [section(page, "কাস্টমারকে মেসেজ").locator("select"), section(page, "কাস্টমারকে মেসেজ").locator("textarea"), section(page, "কাস্টমারকে মেসেজ").getByRole("link", { name: "WhatsApp-এ খুলুন" })] });
  await picture(phone, "order-courier", null, { height: 620, top: (page) => section(page, "কুরিয়ার"), marks: (page) => [field(page, "কুরিয়ারের নাম"), field(page, "ট্র্যাকিং নম্বর")] });
  await picture(phone, "payments", waiting, { height: 960, marks: (page) => [page.locator("main strong", { hasText: "SAMPLE" }), labelled(page, "কত টাকা এসেছে"), page.getByRole("button", { name: /গ্রহণ করুন/ }), button(page, "মেলেনি")] });
  await picture(phone, "customers", "/admin/customers", { height: 700 });
  await picture(phone, "order-phone", "/admin/orders/new", { height: 700 });

  // --- Shop ------------------------------------------------------------------
  await picture(phone, "product-name", "/admin/products/1", { marks: (page) => [field(page, "পণ্যের নাম"), field(page, "ক্যাটাগরি"), field(page, "এক লাইনের পরিচয়")] });
  await picture(phone, "product-price", null, { top: (page) => section(page, "সাইজ, দাম ও স্টক"), marks: (page) => [field(page, "সাইজ বা ওজন"), field(page, "দাম"), field(page, "ছাড়ের দাম"), field(page, "স্টক")] });
  await picture(phone, "product-photo", null, { height: 560, top: (page) => section(page, "ছবি"), marks: (page) => [page.locator("label", { hasText: "ছবি যোগ করুন" })] });
  await picture(phone, "stock", "/admin/inventory", { before: async (page) => { await page.locator("main details summary").nth(1).click(); await page.waitForTimeout(300); }, top: (page) => page.locator("main details[open]").last(), marks: (page) => { const row = page.locator("main details[open]").last(); return [row.getByRole("group").first(), row.getByLabel("কয়টি"), row.getByLabel("কারণ"), row.getByRole("button", { name: "সেভ করুন" })]; } });
  await picture(phone, "category", "/admin/categories", { before: async (page) => { await button(page, "নতুন ক্যাটাগরি").click(); await page.waitForTimeout(250); } });
  await picture(phone, "csv", "/admin/products/import", { height: 900 });

  // --- Words, pictures and videos ---------------------------------------------
  await picture(phone, "video", "/admin/videos", { before: async (page) => { await button(page, "ভিডিও যোগ করুন").click(); await page.waitForTimeout(250); }, marks: (page) => [field(page, "ইউটিউব লিংক"), field(page, "শিরোনাম"), field(page, "বিষয়")] });
  await picture(phone, "article", "/admin/articles/new", { marks: (page) => [field(page, "শিরোনাম"), field(page, "ধরন"), field(page, "সারকথা")] });
  await picture(phone, "article-tools", "/admin/articles/1", { top: (page) => page.getByRole("button", { name: "লিখুন" }), marks: (page) => [page.getByRole("button", { name: "উপশিরোনাম" }), page.getByRole("button", { name: "দেখে নিন" })] });
  await picture(phone, "homepage", "/admin/homepage", { marks: (page) => [page.getByRole("button", { name: /উপরে নিন/ }).nth(1), page.locator("main details summary").nth(2)] });
  await picture(phone, "announcement", "/admin/announcements");

  // --- Settings ---------------------------------------------------------------
  await picture(phone, "settings", "/admin/settings", { marks: (page) => [page.locator("main nav").first(), field(page, "দোকানের নাম")] });
  await picture(phone, "delivery", "/admin/settings/delivery", { height: 860, before: async (page) => { await page.locator("main details summary").first().click(); await page.waitForTimeout(250); }, top: (page) => page.locator("label", { hasText: "ডেলিভারি চার্জ (৳)" }), marks: (page) => [field(page, "ডেলিভারি চার্জ (৳)"), field(page, "কত টাকার বেশি হলে ফ্রি (৳)"), page.locator("summary", { hasText: "এই এলাকার জেলা" })] });
  await picture(phone, "bkash", "/admin/settings/payments", { top: (page) => page.getByRole("heading", { name: /bKash/ }), marks: (page) => { const card = page.locator("section", { has: page.getByRole("heading", { name: /bKash/ }) }).last(); return [card.getByLabel("আপনার নম্বর"), card.getByLabel("অ্যাকাউন্টের ধরন")]; } });
  await picture(phone, "notifications", "/admin/settings/notifications", { height: 820 });
  await picture(phone, "backup", "/admin/backup", { height: 640 });

  // --- What a customer sees ----------------------------------------------------
  await picture(visitor, "shop-home", "/");
  await picture(visitor, "shop-list", "/shop");
  await visitor.goto(`${BASE}/product/budgerigar-seed-mix`, { waitUntil: "networkidle" });
  await picture(visitor, "shop-product", null, { top: (page) => page.getByRole("heading", { level: 1 }) });
  await visitor.getByRole("button", { name: "কার্টে যোগ করুন", exact: true }).click();
  await visitor.waitForTimeout(600);
  await picture(visitor, "shop-checkout", "/checkout");

  // --- On a computer ------------------------------------------------------------
  const desk = await open({ ...DESK, storageState: signedIn });
  await picture(desk, "desktop-dashboard", "/admin", { top: (page) => page.getByRole("heading", { name: "এখন যা করতে হবে" }) });
  await picture(desk, "desktop-products", "/admin/products", { before: (page) => page.getByRole("checkbox", { name: /^বাছাই করুন/ }).first().check() });
  await picture(desk, "desktop-order", newOrder);
  await picture(desk, "invoice", (await desk.getByRole("link", { name: "প্রিন্ট" }).getAttribute("href")), { height: 620 });
} finally {
  await browser.close();
  if (shell) server.kill();
  else process.kill(-server.pid, "SIGTERM");
}
