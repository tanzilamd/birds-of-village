import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { addToCart, customer, owner, says } from "./people";

const PUBLIC = ["/", "/shop", "/shop/budgerigar-food", "/shop?q=zzz", "/guides", "/guides/new-bird-first-weeks", "/videos", "/videos/dQw4w9WgXcQ", "/search?q=পাখি", "/cart", "/checkout", "/track", "/faq", "/contact", "/p/about", "/en", "/en/shop", "/no-such-page"];
const ADMIN = [
  "/admin", "/admin/orders", "/admin/orders/new", "/admin/payments", "/admin/customers", "/admin/customers/1", "/admin/products", "/admin/products/1", "/admin/products/new", "/admin/products/import", "/admin/inventory", "/admin/inventory/history",
  "/admin/categories", "/admin/homepage", "/admin/banners", "/admin/announcements", "/admin/articles", "/admin/articles/1", "/admin/videos", "/admin/reviews", "/admin/faqs", "/admin/pages", "/admin/pages/about", "/admin/media", "/admin/settings",
  "/admin/settings/delivery", "/admin/settings/payments", "/admin/settings/notifications", "/admin/settings/messages", "/admin/settings/website", "/admin/team", "/admin/account", "/admin/audit", "/admin/backup", "/admin/notifications",
];

async function audit(page: Page, path: string): Promise<string[]> {
  await page.goto(path, { waitUntil: "networkidle" });
  // "New" and "pop in" effects would be measured half transparent.
  await page.waitForTimeout(250);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  return violations.map((problem) => `${path} ${problem.id}: ${problem.nodes.slice(0, 3).map((node) => `${node.target.join(" ")} ${node.failureSummary?.split("\n")[1]?.trim() ?? ""}`).join(" || ")}`);
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("public pages have no accessibility problems a machine can find", async ({ browser }) => {
  test.setTimeout(180_000);
  // With both sizes on offer, reduced prices and offer labels are on the page and get checked too.
  const admin = await owner(browser);
  await admin.goto("/admin/products?q=হাঁড়ি");
  await admin.getByRole("link", { name: "রঙিন হাঁড়ি" }).first().click();
  for (const size of [0, 1]) await admin.getByLabel("ছাড়ের দাম").nth(size).fill("80");
  await admin.getByRole("button", { name: "সেভ করুন" }).first().click();
  await says(admin, "সেভ হয়েছে");

  const page = await customer(browser);
  await page.goto("/shop?q=হাঁড়ি");
  const product = (await page.getByRole("link", { name: "রঙিন হাঁড়ি" }).first().getAttribute("href"))!;
  await addToCart(page, product);
  const problems: string[] = [];
  for (const path of [...PUBLIC, product]) problems.push(...(await audit(page, path)));
  expect(problems).toEqual([]);
});

test("dashboard pages have no accessibility problems a machine can find", async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await owner(browser);
  const problems: string[] = [];
  for (const path of ADMIN) problems.push(...(await audit(page, path)));
  expect(problems).toEqual([]);
});

/** Width of the narrowest product card on the page, or null when there are none. */
const narrowestCard = (page: Page) => page.evaluate(() => {
  const widths = [...document.querySelectorAll("main article")].map((card) => card.getBoundingClientRect().width);
  return widths.length ? Math.round(Math.min(...widths)) : null;
});

test("nothing scrolls sideways or gets squeezed, from the smallest phone to a wide screen", async ({ browser }) => {
  test.setTimeout(300_000);
  const problems: string[] = [];
  for (const [width, height] of [[320, 640], [360, 780], [768, 1024], [1024, 768], [1440, 900]] as const) {
    const shopper = await customer(browser);
    const admin = await owner(browser);
    for (const page of [shopper, admin]) await page.setViewportSize({ width, height });
    for (const path of PUBLIC) {
      await shopper.goto(path);
      if ((await overflow(shopper)) > 0) problems.push(`${width}px ${path}: ${await overflow(shopper)}px too wide`);
      const card = await narrowestCard(shopper);
      if (card !== null && card < (width < 1024 ? 130 : 190)) problems.push(`${width}px ${path}: a product card is only ${card}px wide`);
    }
    for (const path of ADMIN) {
      await admin.goto(path);
      if ((await overflow(admin)) > 0) problems.push(`${width}px ${path}: ${await overflow(admin)}px too wide`);
    }
    await shopper.context().close();
    await admin.context().close();
  }
  expect(problems).toEqual([]);
});

test("the whole order can be placed with a keyboard", async ({ browser }) => {
  const page = await customer(browser);
  await page.goto("/shop?q=হাঁড়ি");
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus"), "the first stop skips the menu").toHaveText("মূল অংশে যান");
  await page.keyboard.press("Enter");
  const card = page.getByRole("link", { name: "রঙিন হাঁড়ি" }).first();
  await card.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("রঙিন হাঁড়ি");
  await page.getByRole("button", { name: "কার্টে যোগ করুন", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("কার্টে যোগ হয়েছে")).toBeVisible();
  await page.goto("/checkout");
  for (const [label, text] of [["নাম", "কিবোর্ড ক্রেতা"], ["মোবাইল নম্বর", "01812000222"]] as const) {
    await page.getByLabel(label, { exact: label === "নাম" }).focus();
    await page.keyboard.type(text);
  }
  await page.getByRole("button", { name: "অর্ডার নিশ্চিত করুন" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(":focus"), "focus moves to the message about what is missing").toContainText("কয়েকটি ঘর ঠিক করতে হবে");
});
