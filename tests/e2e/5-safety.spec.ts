import { type APIRequestContext, expect, test } from "@playwright/test";
import type { RouteConfigEntry } from "@react-router/dev/routes";
import routes from "../../app/routes";
import { customer, newPerson, owner, OWNER, says, signIn, STAFF } from "./people";

/** Every address below /admin, read from the real route list, so a new page cannot be forgotten here. */
async function adminPaths(orderNo: string): Promise<string[]> {
  const entries = (await routes).find((entry) => entry.path === "admin" && entry.children)!.children!;
  const flat = (list: RouteConfigEntry[]): string[] => list.flatMap((entry) => [entry.path ?? "", ...flat(entry.children ?? [])]);
  return flat(entries).map((path) => `/admin/${path.replace(":orderNo", orderNo).replace(":slug", "about").replace(":id", "1").replace("*", "no-such-page")}`.replace(/\/$/, ""));
}

const PRIVATE = /রহিমা|০১৭১২|01712345678|ধানমন্ডি|owner@example|staff@example/;
let orderNo = "";
let paths: string[] = [];

test.beforeAll(async ({ browser }) => {
  const admin = await owner(browser);
  await admin.goto("/admin/orders");
  orderNo = (await admin.locator("a[href^='/admin/orders/BV-']").first().getAttribute("href"))!.split("/").pop()!;
  paths = await adminPaths(orderNo);
  await admin.close();
});

test("without signing in, no dashboard address answers with anything", async ({ playwright, baseURL }) => {
  expect(paths.length).toBeGreaterThan(40);
  const stranger = await playwright.request.newContext({ baseURL, maxRedirects: 0 });
  for (const path of paths) {
    const page = await stranger.get(path);
    expect(page.status(), path).toBe(302);
    expect(page.headers().location, path).toMatch(/^\/admin\/login/);
    // The same pages asked for the way the browser does in the background, with and without a hint to skip the guard.
    for (const address of [`${path}.data`, `${path}.data?_routes=routes%2Fadmin%2Forders`]) {
      const response = await stranger.get(address.replace("/admin.data", "/admin.data"));
      const body = await response.text();
      expect(body, address).not.toMatch(PRIVATE);
      expect(response.status() === 302 || body.includes("/admin/login"), `${address} ${response.status()} ${body.slice(0, 120)}`).toBe(true);
    }
    const post = await stranger.post(path, { form: { intent: "save", id: "1", status: "delivered", to: "cancelled" }, headers: { Origin: baseURL! } });
    expect([302, 202], `${path} POST ${post.status()}`).toContain(post.status());
    expect(await post.text()).not.toMatch(PRIVATE);
  }
});

test("a staff member sees orders and stock, and nothing beyond", async ({ browser, baseURL }) => {
  const admin = await owner(browser);
  await admin.goto("/admin/team");
  await admin.getByLabel("নাম").fill(STAFF.name);
  await admin.getByLabel("ইমেইল").fill(STAFF.email);
  await admin.getByLabel("প্রথম পাসওয়ার্ড").fill(STAFF.password);
  await admin.getByRole("button", { name: "যোগ করুন" }).click();
  await says(admin, "এখন সাইন ইন করতে পারবেন");

  const staff = await newPerson(browser);
  await signIn(staff, STAFF);
  await expect(staff.getByRole("heading", { level: 1 })).toContainText(STAFF.name);
  const allowed = /^\/admin(\/(badges|notifications|account|orders.*|customers.*|inventory.*|no-such-page))?$/;
  const ask = staff.context().request;
  for (const path of paths) {
    const response = await ask.get(path);
    if (allowed.test(path)) expect([200, 404], path).toContain(response.status());
    else expect(response.status(), path).toBe(path === "/admin/media/upload" ? 405 : 403);
    if (!allowed.test(path)) {
      const post = await ask.post(path, { form: { intent: "save", id: "1" }, headers: { Origin: baseURL! } });
      expect(post.status(), `POST ${path}`).toBe(403);
      const background = await (await ask.get(`${path}.data`)).text();
      expect(background, `${path}.data`).not.toMatch(/owner@example|account_number|ADMIN_SETUP/);
    }
  }
  // Money needs its own permission even on the order page that staff may open.
  const money = await ask.post(`/admin/orders/${orderNo}`, { form: { intent: "record-payment", method: "cod", amount: "100" }, headers: { Origin: baseURL! } });
  expect(money.status()).toBe(400);
  expect(await money.text()).toContain("পেমেন্টের কাজ করার অনুমতি আপনার নেই");

  // Closing the account ends the open session at once.
  await admin.goto("/admin/team");
  const row = admin.locator("details", { hasText: STAFF.email });
  await row.locator("summary").click();
  await row.getByLabel("সাইন ইন করতে পারবেন").uncheck();
  await row.getByRole("button", { name: "সেভ করুন" }).click();
  await says(admin, "সদস্যের তথ্য সেভ হয়েছে");
  await staff.goto("/admin/orders");
  await expect(staff).toHaveURL(/\/admin\/login/);
});

test("another website cannot act in the owner's name", async ({ browser, baseURL }) => {
  const admin = await owner(browser);
  const ask = admin.context().request;
  const form = { intent: "save", name: "হ্যাক", isOpen: "on", minOrder: "0", maxQtyPerItem: "1" };
  for (const headers of [{ Origin: "https://evil.example" }, { Origin: "null" }, { "Sec-Fetch-Site": "cross-site" }] as Array<Record<string, string>>) {
    expect((await ask.post("/admin/settings", { form, headers })).status(), JSON.stringify(headers)).toBe(403);
    expect((await ask.post("/admin/logout", { headers })).status()).toBe(403);
    expect((await ask.post("/cart", { form: { intent: "add" }, headers })).status()).toBe(403);
  }
  expect((await ask.post("/admin/settings.data", { form, headers: { Origin: "https://evil.example" } })).status()).toBe(403);
  await admin.goto("/admin/settings");
  await expect(admin.getByLabel("দোকানের নাম")).not.toHaveValue("হ্যাক");
  expect(baseURL).toBeTruthy();
});

test("pages carry strict security headers and allow no inline scripts from outside", async ({ browser }) => {
  const visitor = await customer(browser);
  for (const path of ["/", "/shop", "/admin/login", "/track"]) {
    const response = (await visitor.goto(path))!;
    const headers = response.headers();
    const policy = headers["content-security-policy"] ?? "";
    expect(policy, path).toMatch(/script-src [^;]*'nonce-[A-Za-z0-9]{16,}'/);
    expect(policy.match(/script-src [^;]*/)?.[0], path).not.toContain("unsafe-inline");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("base-uri");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBeTruthy();
  }
  for (const path of ["/admin/login", "/checkout", "/track"]) expect((await visitor.request.get(path)).headers()["cache-control"], path).toMatch(/no-store|private/);
  // A search word is shown back to the visitor as text, never as markup.
  await visitor.goto(`/search?q=${encodeURIComponent('"><img src=x onerror=alert(1)><script>alert(1)</script>')}`);
  await expect(visitor.locator("img[src=x]")).toHaveCount(0);
  expect((await visitor.goto("/robots.txt"))?.status()).toBe(200);
  expect(await visitor.locator("body").innerText()).toContain("Disallow: /admin");
});

test("uploads accept real pictures only", async ({ browser, baseURL }) => {
  const admin = await owner(browser);
  await admin.goto("/admin/media");
  const send = async (name: string, type: string, body: Buffer) => {
    const response = await admin.context().request.post("/admin/media/upload", { multipart: { files: { name, mimeType: type, buffer: body } }, headers: { Origin: baseURL! } });
    return response.status();
  };
  expect(await send("page.html", "text/html", Buffer.from("<script>alert(1)</script>"))).toBe(400);
  expect(await send("photo.png", "image/png", Buffer.from("<script>alert(1)</script>"))).toBe(400);
  expect(await send("drawing.svg", "image/svg+xml", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>"))).toBe(400);
  expect(await send("empty.png", "image/png", Buffer.alloc(0))).toBe(400);
});

test("prices, totals and stock sent by a browser are never believed", async ({ browser, baseURL }) => {
  const shopper = await customer(browser);
  await shopper.goto("/shop?q=হাঁড়ি");
  await shopper.getByRole("link", { name: "রঙিন হাঁড়ি" }).first().click();
  await shopper.getByRole("button", { name: "কার্টে যোগ করুন", exact: true }).click();
  await says(shopper, "কার্টে যোগ হয়েছে");
  const ask: APIRequestContext = shopper.context().request;
  const key = crypto.randomUUID();
  const order = { key, name: "চালাক ক্রেতা", phone: "01812000111", district: "dhaka", area: "", address: "ধানমন্ডি, ঢাকা", note: "", payment: "cod", shown_total: "1", price: "1", total: "1", discount: "500", deliveryFee: "0" };
  const response = await ask.post("/checkout", { form: order, headers: { Origin: baseURL! }, maxRedirects: 0 });
  // 90 + 60 delivery is the real total, so an order for 1 taka is stopped and shown again.
  expect(response.status()).toBe(400);
  const honest = await ask.post("/checkout", { form: { ...order, shown_total: "150" }, headers: { Origin: baseURL! }, maxRedirects: 0 });
  expect(honest.status()).toBe(302);
  const page = await ask.get(honest.headers().location!);
  const text = await page.text();
  expect(text).toContain("৳১৫০");
  // Nothing internal travels to the customer's browser with the order.
  expect(text).not.toMatch(/delivery_note|close_reason|idempotency|actor_name|token_hash|admin_user/);
});

test("guessing passwords is stopped after a few tries", async ({ browser }) => {
  const guesser = await newPerson(browser);
  await guesser.goto("/admin/login");
  let locked = false;
  for (let attempt = 0; attempt < 12 && !locked; attempt += 1) {
    await guesser.getByLabel("ইমেইল").fill(OWNER.email);
    await guesser.getByLabel("পাসওয়ার্ড").fill(`guess-${attempt}`);
    await guesser.getByRole("button", { name: "সাইন ইন করুন" }).click();
    await expect(guesser.getByRole("alert")).toBeVisible();
    await guesser.waitForLoadState("networkidle");
    locked = (await guesser.getByRole("alert").innerText()).includes("১৫ মিনিট");
  }
  expect(locked).toBe(true);
  // Even the right password waits now, and the owner who is already signed in is not disturbed.
  await guesser.getByLabel("পাসওয়ার্ড").fill(OWNER.password);
  await guesser.getByRole("button", { name: "সাইন ইন করুন" }).click();
  await expect(guesser).toHaveURL(/login/);
  const admin = await owner(browser);
  await admin.goto("/admin/audit");
  await says(admin, "সাইন ইন ব্যর্থ");
});
