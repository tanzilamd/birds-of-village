import { expect, test } from "@playwright/test";
import { addToCart, CUSTOMER, customer, newPerson, owner, says } from "./people";

test("the owner reviews a draft guide, publishes it, and readers can find it", async ({ browser }) => {
  const admin = await owner(browser);
  const reader = await customer(browser);
  await admin.goto("/admin/articles");
  await says(admin, /টি লেখা এখনো যাচাই করা হয়নি/);
  await admin.getByRole("link", { name: /নতুন পাখি ঘরে আনার পর/ }).click();
  await admin.getByLabel("যাচাইয়ের অবস্থা").selectOption("owner_reviewed");
  await admin.locator("section", { hasText: "সঙ্গে যা দেখাবেন" }).getByLabel("পণ্য").fill("দানা মিক্স");
  await admin.getByRole("button", { name: /পরীক্ষার দানা মিক্স/ }).click();
  await admin.getByRole("button", { name: "প্রকাশ করুন" }).click();
  await says(admin, "ওয়েবসাইটে দেখা যাচ্ছে");

  await reader.goto("/guides");
  await reader.getByRole("link", { name: /নতুন পাখি ঘরে আনার পর/ }).first().click();
  await expect(reader.getByRole("heading", { level: 1 })).toContainText("নতুন পাখি ঘরে আনার পর");
  await expect(reader.getByRole("link", { name: "পরীক্ষার দানা মিক্স" }).first()).toBeVisible();
  await reader.goto("/search?q=নতুন পাখী আলাদা");
  await expect(reader.getByRole("link", { name: /নতুন পাখি ঘরে আনার পর/ }).first()).toBeVisible();
  const map = await (await reader.request.get("/sitemap.xml")).text();
  expect(map).toContain("/guides/new-bird-first-weeks");
  expect(map, "drafts stay out of the sitemap").not.toContain("winter-bird-room-safety");
});

test("a new article is written with the toolbar and kept as a draft first", async ({ browser }) => {
  const admin = await owner(browser);
  await admin.goto("/admin/articles/new");
  await admin.getByLabel("শিরোনাম", { exact: true }).fill("আমাদের নতুন খাঁচা");
  await admin.getByLabel("ধরন").selectOption("blog");
  const body = admin.getByRole("textbox", { name: "লেখা", exact: true });
  await body.fill("আজ কলোনিতে নতুন খাঁচা বসালাম। সবাই মিলে রং করেছি, হাঁড়ি ঝুলিয়েছি।");
  await body.press("Control+Home");
  await admin.getByRole("button", { name: "সতর্কতা বাক্স" }).click();
  await admin.getByRole("button", { name: "খসড়া রাখুন" }).click();
  await expect(admin).toHaveURL(/\/admin\/articles\/\d+$/);
  const [preview] = await Promise.all([admin.waitForEvent("popup"), admin.getByRole("link", { name: "আগে দেখে নিন" }).click()]);
  await expect(preview.getByRole("heading", { level: 1 })).toHaveText("আমাদের নতুন খাঁচা");
  const stranger = await customer(browser);
  expect((await stranger.goto(new URL(preview.url()).pathname))?.status()).toBe(404);
});

test("policy pages cannot go live while owner decisions are still open", async ({ browser }) => {
  const admin = await owner(browser);
  await admin.goto("/admin/pages");
  await admin.getByRole("link", { name: /ফেরত/ }).click();
  await admin.getByLabel("ওয়েবসাইটে প্রকাশ করুন").check();
  await admin.getByRole("button", { name: "সেভ করুন" }).click();
  await says(admin, /আগে নিজের সিদ্ধান্ত লিখুন/);
  await admin.getByRole("textbox", { name: "লেখা", exact: true }).fill("পরীক্ষার ফেরত নীতি। হাতে পাওয়ার দিনেই জানাতে হবে।");
  await admin.getByRole("button", { name: "সেভ করুন" }).click();
  await says(admin, "সেভ হয়েছে। ওয়েবসাইটে দেখা যাচ্ছে।");
  const reader = await customer(browser);
  await reader.goto("/p/returns");
  await says(reader, "পরীক্ষার ফেরত নীতি");
});

test("homepage parts, banners and announcements change what visitors see", async ({ browser }) => {
  const admin = await owner(browser);
  const visitor = await customer(browser);
  await admin.goto("/admin/banners");
  await admin.getByRole("button", { name: "নতুন ব্যানার" }).click();
  await admin.getByLabel("শিরোনাম", { exact: true }).fill("শীতের প্রস্তুতি");
  await admin.getByLabel("বোতামের লেখা", { exact: true }).fill("দেখুন");
  await admin.getByRole("button", { name: "সেভ করুন" }).click();
  await says(admin, "বোতাম চাপলে কোথায় যাবে, সেই লিংক দিন");
  await admin.getByLabel("কোথায় যাবে").fill("javascript:alert(1)");
  await admin.getByRole("button", { name: "সেভ করুন" }).click();
  await expect(admin.getByRole("alert")).toBeVisible();
  await admin.getByLabel("কোথায় যাবে").fill("/guides");
  await admin.getByRole("button", { name: "সেভ করুন" }).click();
  await says(admin, "ব্যানার সেভ হয়েছে");
  await visitor.goto("/");
  await says(visitor, "শীতের প্রস্তুতি");

  await admin.goto("/admin/announcements");
  await admin.getByLabel("ঘোষণা", { exact: true }).fill("শুক্রবার পার্সেল যাবে না");
  await admin.getByRole("button", { name: "সেভ করুন" }).first().click();
  await says(admin, "ঘোষণা সেভ হয়েছে");
  await admin.goto("/admin/homepage");
  const banners = admin.locator("details", { has: admin.locator("summary", { hasText: "ট্যাবে যেগুলো চালু আছে" }) });
  await banners.locator("summary").click();
  await banners.getByLabel("হোমপেজে দেখান").uncheck();
  await banners.getByRole("button", { name: "সেভ করুন" }).click();
  await says(admin, "হোমপেজ বদলেছে");
  await visitor.goto("/");
  await says(visitor, "শুক্রবার পার্সেল যাবে না");
  await expect(visitor.getByText("শীতের প্রস্তুতি")).toHaveCount(0);
});

test("a video is added by its link, and a duplicate is refused", async ({ browser }) => {
  const admin = await owner(browser);
  await admin.goto("/admin/videos");
  await admin.getByRole("button", { name: "ভিডিও যোগ করুন" }).click();
  const panel = admin.locator("section", { has: admin.getByRole("heading", { name: "নতুন ভিডিও", exact: true }) });
  await panel.getByLabel("ইউটিউব লিংক").fill("https://youtu.be/dQw4w9WgXcQ?si=abc");
  await panel.getByLabel("শিরোনাম", { exact: true }).fill("পরীক্ষার ভিডিও");
  await panel.getByRole("button", { name: "সেভ করুন" }).click();
  await says(admin, "ভিডিও সেভ হয়েছে");
  await admin.getByRole("button", { name: "ভিডিও যোগ করুন" }).click();
  await panel.getByLabel("ইউটিউব লিংক").fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  await panel.getByLabel("শিরোনাম", { exact: true }).fill("আবার একই ভিডিও");
  await panel.getByRole("button", { name: "সেভ করুন" }).click();
  await says(admin, "এই ভিডিও আগে থেকেই আছে");
  const visitor = await customer(browser);
  await visitor.goto("/videos?q=পরীক্ষার ভিডিও");
  await visitor.getByRole("link", { name: /পরীক্ষার ভিডিও/ }).first().click();
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("পরীক্ষার ভিডিও");
  // The player loads only after a tap, so a page with videos stays light.
  await expect(visitor.locator("iframe")).toHaveCount(0);
});

test("English pages, missing pages and maintenance mode", async ({ browser }) => {
  const visitor = await customer(browser);
  await visitor.goto("/en/shop");
  await expect(visitor.locator("html")).toHaveAttribute("lang", "en");
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(/Shop/);
  await visitor.getByRole("link", { name: "বাংলায় দেখুন" }).first().click();
  await expect(visitor.locator("html")).toHaveAttribute("lang", "bn");
  for (const missing of ["/nothing-here", "/product/no-such-product", "/guides/no-such-guide", "/en/shop/no-such-group", "/fr/shop"]) {
    expect((await visitor.goto(missing))?.status(), missing).toBe(404);
    await expect(visitor.getByRole("heading", { level: 1 }), missing).toHaveText(/পাতাটি নেই|does not exist/);
    await expect(visitor.getByRole("banner"), `${missing} keeps the shop's menu`).toBeVisible();
  }
  // Someone who came through an old link can search straight from there.
  await visitor.goto("/product/no-such-product");
  await visitor.locator("#missing-search").fill("হাঁড়ি");
  await visitor.keyboard.press("Enter");
  await expect(visitor.getByRole("link", { name: "রঙিন হাঁড়ি" }).first()).toBeVisible();

  const admin = await owner(browser);
  await admin.goto("/admin/settings/website");
  await admin.getByLabel("পুরো ওয়েবসাইট বন্ধ রাখুন").check();
  await admin.getByRole("button", { name: "সেভ করুন" }).click();
  await says(admin, "দোকান এখন কাস্টমারের জন্য বন্ধ");
  const closed = await visitor.goto("/shop");
  expect(closed?.status()).toBe(503);
  expect(closed?.headers()["retry-after"]).toBeTruthy();
  expect((await admin.goto("/shop"))?.status(), "the owner can still look around").toBe(200);
  await admin.goto("/admin/settings/website");
  await admin.getByLabel("পুরো ওয়েবসাইট বন্ধ রাখুন").uncheck();
  await admin.getByRole("button", { name: "সেভ করুন" }).click();
  await says(admin, "সেভ হয়েছে।");
  expect((await visitor.goto("/shop"))?.status()).toBe(200);
});

test("ordering works even when scripts do not load on a poor connection", async ({ browser }) => {
  const shopper = await newPerson(browser, { javaScriptEnabled: false });
  await shopper.goto("/shop");
  await shopper.getByRole("link", { name: "রঙিন হাঁড়ি" }).first().click();
  await shopper.getByRole("button", { name: "কার্টে যোগ করুন", exact: true }).click();
  await expect(shopper.getByRole("heading", { level: 1 })).toBeVisible();
  await shopper.goto("/cart");
  await shopper.getByRole("link", { name: "অর্ডার করতে এগোন" }).click();
  await shopper.getByLabel("নাম", { exact: true }).fill(CUSTOMER.name);
  await shopper.getByLabel("মোবাইল নম্বর").fill("01712345678");
  await shopper.getByLabel("জেলা").selectOption("dhaka");
  await shopper.getByLabel("পুরো ঠিকানা").fill(CUSTOMER.address);
  await shopper.getByRole("button", { name: "অর্ডার নিশ্চিত করুন" }).click();
  // Without scripts the total could not update while typing, so the page may ask once more with the full total.
  if (!/BV-/.test(shopper.url())) await shopper.getByRole("button", { name: "অর্ডার নিশ্চিত করুন" }).click();
  await expect(shopper).toHaveURL(/\/order\/BV-/);
  await says(shopper, "অর্ডার পেয়েছি, ধন্যবাদ!");
});

test("the shop can stop taking orders without closing", async ({ browser }) => {
  const admin = await owner(browser);
  const shopper = await customer(browser);
  await shopper.goto("/shop?q=হাঁড়ি");
  await addToCart(shopper, (await shopper.getByRole("link", { name: "রঙিন হাঁড়ি" }).first().getAttribute("href"))!);
  const setOpen = async (open: boolean) => {
    await admin.goto("/admin/settings");
    await admin.getByLabel("ওয়েবসাইটে অর্ডার চালু").setChecked(open);
    await admin.getByRole("button", { name: "সেভ করুন" }).click();
    await says(admin, "সেটিংস সেভ হয়েছে");
  };
  await setOpen(false);
  await shopper.goto("/checkout");
  await says(shopper, /অর্ডার নেওয়া/);
  await expect(shopper.getByRole("button", { name: "অর্ডার নিশ্চিত করুন" })).toHaveCount(0);
  await setOpen(true);
  await shopper.goto("/checkout");
  await expect(shopper.getByRole("button", { name: "অর্ডার নিশ্চিত করুন" })).toBeVisible();
});
