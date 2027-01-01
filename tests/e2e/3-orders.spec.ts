import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { addToCart, CUSTOMER, customer, fillCheckout, newPerson, owner, placeOrder, says } from "./people";

const PRODUCT = "/shop";
let productPage = "";

/** Stock as the owner sees it on the stock page. */
async function stockOf(page: Page, name: string, size: string): Promise<string> {
  await page.goto(`/admin/inventory?q=${encodeURIComponent(name)}`);
  const row = page.locator("summary", { hasText: `${name}, ${size}` });
  return (await row.innerText()).match(/([০-৯,]+)টি(, কম)?\s*$/)?.[1] ?? (await row.innerText());
}

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto(PRODUCT);
  productPage = (await page.getByRole("link", { name: "পরীক্ষার দানা মিক্স" }).first().getAttribute("href"))!;
  await page.close();
});

test("cash on delivery: from the shop to the customer's hands", async ({ browser }) => {
  const shopper = await customer(browser);
  const admin = await owner(browser);
  expect(await stockOf(admin, "পরীক্ষার দানা মিক্স", "৫০০ গ্রাম")).toBe("২০");

  await addToCart(shopper, productPage, "৫০০ গ্রাম");
  await shopper.goto("/cart");
  await shopper.getByRole("button", { name: /বাড়ান/ }).first().click();
  await says(shopper, "৳২৩০");
  await shopper.getByRole("link", { name: "অর্ডার করতে এগোন" }).click();

  // Mistakes are explained next to the right fields, and typed text stays.
  await shopper.getByLabel("নাম", { exact: true }).fill(CUSTOMER.name);
  await shopper.getByLabel("মোবাইল নম্বর").fill("12345");
  await shopper.getByRole("button", { name: "অর্ডার নিশ্চিত করুন" }).click();
  await says(shopper, "কয়েকটি ঘর ঠিক করতে হবে");
  await expect(shopper.getByLabel("নাম", { exact: true })).toHaveValue(CUSTOMER.name);
  await fillCheckout(shopper);
  await says(shopper, "৳২৯০", "two packs plus Dhaka delivery");
  const orderNo = await placeOrder(shopper);
  expect(await stockOf(admin, "পরীক্ষার দানা মিক্স", "৫০০ গ্রাম")).toBe("১৮");

  // Knowing the number is not enough to see the order.
  const stranger = await newPerson(browser);
  await stranger.goto(`/order/${orderNo}`);
  await expect(stranger.getByText(CUSTOMER.name)).toHaveCount(0);
  await expect(stranger.getByText(CUSTOMER.address)).toHaveCount(0);
  await stranger.goto("/track");
  await stranger.getByLabel(/অর্ডার নম্বর/).fill(orderNo);
  await stranger.getByLabel(/মোবাইল নম্বর/).fill("01999999999");
  await stranger.getByRole("button", { name: /দেখুন|খুঁজুন/ }).last().click();
  await expect(stranger.getByRole("alert")).toBeVisible();
  // With the right phone number it opens, for example on the customer's other phone.
  await stranger.getByLabel(/মোবাইল নম্বর/).fill("01712345678");
  await stranger.getByRole("button", { name: /দেখুন|খুঁজুন/ }).last().click();
  await expect(stranger).toHaveURL(new RegExp(`/order/${orderNo}`));

  // The owner works through the steps.
  await admin.goto("/admin");
  await admin.getByRole("link", { name: /অর্ডার নিশ্চিত করা বাকি/ }).click();
  await admin.getByRole("link", { name: new RegExp(orderNo) }).click();
  await admin.getByRole("button", { name: "অর্ডার নিশ্চিত করুন" }).click();
  await says(admin, 'অর্ডার এখন "নিশ্চিত"');
  await admin.getByPlaceholder(/ভেতরের নোট/).fill("কাস্টমার বিকেলে ফোন ধরেন");
  await admin.getByRole("button", { name: "নোট রাখুন" }).click();
  await says(admin, "নোট রাখা হয়েছে");
  await admin.getByRole("button", { name: /প্রস্তুত|প্যাক/ }).first().click();
  await says(admin, 'অর্ডার এখন "প্রস্তুত হচ্ছে"');
  await admin.locator("#ship-courier").fill("পরীক্ষা কুরিয়ার");
  await admin.locator("#ship-code").fill("TRK-778899");
  await admin.getByRole("button", { name: /পাঠানো হয়েছে|পাঠিয়েছি|পাঠান/ }).first().click();
  await says(admin, 'অর্ডার এখন "পাঠানো হয়েছে"');

  await shopper.reload();
  await says(shopper, "TRK-778899");
  await expect(shopper.getByText("কাস্টমার বিকেলে ফোন ধরেন"), "internal notes stay internal").toHaveCount(0);

  await says(admin, "৳২৯০ ক্যাশ পাওয়া গেছে বলে হিসাবে যোগ হবে");
  await admin.getByRole("button", { name: /ডেলিভারি/ }).first().click();
  await says(admin, 'অর্ডার এখন "ডেলিভারি সম্পন্ন"');
  await admin.goto("/admin");
  await says(admin, "৳২৩০", "sales count goods, not the delivery fee");

  // Only now can the customer review what arrived. The owner decides whether it is shown.
  await shopper.reload();
  await shopper.getByLabel(/৫/).first().check({ force: true });
  await shopper.getByRole("textbox").last().fill("পাখিরা বেশ পছন্দ করেছে");
  await shopper.getByRole("button", { name: /মতামত|পাঠান/ }).last().click();
  await expect(shopper.getByRole("status").first()).toBeVisible();
  await shopper.goto(productPage);
  await expect(shopper.getByText("পাখিরা বেশ পছন্দ করেছে")).toHaveCount(0);
  await admin.goto("/admin/reviews?status=pending");
  await admin.getByRole("button", { name: "প্রকাশ করুন" }).click();
  await says(admin, "মতামতটি এখন ওয়েবসাইটে দেখা যাবে");
  await shopper.goto(productPage);
  await says(shopper, "পাখিরা বেশ পছন্দ করেছে");
});

test("bKash: nothing counts as paid until the owner has checked it", async ({ browser }) => {
  const shopper = await customer(browser);
  const admin = await owner(browser);
  await addToCart(shopper, productPage, "১ কেজি");
  await shopper.goto("/checkout");
  await fillCheckout(shopper);
  await shopper.getByLabel("bKash").check();
  await says(shopper, "০১৮১২-৩৪৫৬৭৮");
  await shopper.getByRole("button", { name: "অর্ডার নিশ্চিত করুন" }).click();
  await says(shopper, "Transaction ID লিখুন।");
  await shopper.getByLabel(/Transaction ID/).fill("abc1def2gh");
  const orderNo = await placeOrder(shopper);
  await says(shopper, /যাচাই/);

  await admin.goto("/admin/payments");
  await says(admin, "ABC1DEF2GH");
  await admin.locator("input[name=note]").first().fill("এই নম্বরে টাকা আসেনি");
  await admin.getByRole("button", { name: "মেলেনি" }).click();
  await says(admin, "হয়ে গেছে");

  await shopper.reload();
  await says(shopper, "এই নম্বরে টাকা আসেনি");
  await shopper.getByLabel(/Transaction ID/).fill("XYZ9KLM8NP");
  await shopper.getByRole("button", { name: /জমা|পাঠান|দিন/ }).last().click();
  await says(shopper, "XYZ9KLM8NP");
  await admin.goto(`/admin/orders/${orderNo}`);
  const invoice = (await admin.getByRole("link", { name: "প্রিন্ট" }).getAttribute("href"))!;
  await admin.goto(invoice);
  await expect(admin.getByRole("alert"), "a warning before the rider is told to collect the money again").toContainText(orderNo);
  await expect(admin.locator("article")).toContainText("সংগ্রহ করতে হবে");
  await admin.goto(`/admin/orders/${orderNo}`);
  await admin.getByRole("button", { name: "টাকা পেয়েছি, গ্রহণ করুন" }).click();
  await says(admin, "পেমেন্ট গ্রহণ করা হয়েছে");
  await says(admin, "পরিশোধিত");
  await admin.goto(invoice);
  await expect(admin.locator("article")).toContainText("পরিশোধিত");
  await expect(admin.getByRole("alert")).toHaveCount(0);
  await shopper.reload();
  await says(shopper, /পাওয়া গেছে|পরিশোধ/);

  // The same transaction ID cannot pay for a second order.
  const another = await customer(browser);
  await addToCart(another, productPage, "৫০০ গ্রাম");
  await another.goto("/checkout");
  await fillCheckout(another);
  await another.getByLabel("bKash").check();
  await another.getByLabel(/Transaction ID/).fill("xyz9klm8np");
  await another.getByRole("button", { name: "অর্ডার নিশ্চিত করুন" }).click();
  await expect(another).toHaveURL(/\/checkout$/);
  await says(another, /আগে/);
});

test("the last pack is sold once, and a cancelled order puts it back", async ({ browser }) => {
  const admin = await owner(browser);
  expect(await stockOf(admin, "পরীক্ষার দানা মিক্স", "১ কেজি")).toBe("২");
  const row = admin.locator("details", { hasText: "পরীক্ষার দানা মিক্স, ১ কেজি" });
  await row.locator("summary").click();
  await row.getByRole("button", { name: "গুনে বসান" }).click();
  await row.getByLabel("এখন মোট কয়টি").fill("১");
  await row.getByRole("button", { name: "সেভ করুন" }).click();
  await says(admin, "স্টক এখন ১টি");

  const [first, second] = [await customer(browser), await customer(browser)];
  for (const page of [first, second]) {
    await addToCart(page, productPage, "১ কেজি");
    await page.goto("/checkout");
    await fillCheckout(page);
  }
  await Promise.all([first, second].map((page) => page.getByRole("button", { name: "অর্ডার নিশ্চিত করুন" }).click()));
  await Promise.all([first, second].map((page) => page.waitForLoadState("networkidle")));
  const done = [first, second].filter((page) => /BV-/.test(page.url()));
  expect(done).toHaveLength(1);
  const loser = done[0] === first ? second : first;
  await expect(loser, "the cart explains what happened").toHaveURL(/\/cart$/);
  await says(loser, "স্টক শেষ, তাই মোটে ধরা হয়নি");
  expect(await stockOf(admin, "পরীক্ষার দানা মিক্স", "১ কেজি")).toMatch(/শেষ/);
  await loser.goto(productPage);
  await loser.getByText("১ কেজি", { exact: true }).first().click();
  await says(loser, /স্টক শেষ|স্টকে নেই/);

  const orderNo = done[0]!.url().match(/BV-\d{4}-\d{4}/)![0];
  await admin.goto(`/admin/orders/${orderNo}`);
  await admin.getByRole("button", { name: "অর্ডার বাতিল করুন" }).click();
  await admin.getByLabel("কারণ").fill("পরীক্ষার জন্য বাতিল");
  await admin.getByRole("button", { name: "অর্ডার বাতিল করুন" }).first().click();
  await says(admin, 'অর্ডার এখন "বাতিল"');
  expect(await stockOf(admin, "পরীক্ষার দানা মিক্স", "১ কেজি")).toBe("১");
});

test("an order taken by phone, then bulk steps, printing, the CSV file and a backup", async ({ browser }) => {
  const admin = await owner(browser);
  await admin.goto("/admin/orders/new");
  await admin.getByLabel("পণ্য খুঁজুন").fill("হাড়ি বড়");
  await admin.getByRole("button", { name: /রঙিন হাঁড়ি, বড়/ }).click();
  await admin.getByRole("button", { name: "বাড়ান: রঙিন হাঁড়ি" }).click();
  await admin.getByLabel("নাম", { exact: true }).fill("ফোনের কাস্টমার");
  await admin.getByLabel("মোবাইল নম্বর").fill("01911223344");
  await admin.getByLabel("জেলা").selectOption("sylhet");
  await admin.getByLabel("পুরো ঠিকানা").fill("জিন্দাবাজার, সিলেট");
  await admin.getByLabel("ছাড় (৳)").fill("২০");
  await says(admin, "৳৩৬০", "260 - 20 + 120");
  await admin.getByRole("button", { name: "অর্ডার রাখুন" }).click();
  await expect(admin).toHaveURL(/\/admin\/orders\/BV-/);
  await says(admin, "হাতে লেখা");
  const orderNo = admin.url().match(/BV-\d{4}-\d{4}/)![0];

  await admin.goto(`/admin/orders?q=${orderNo.slice(3)}`);
  await admin.getByRole("checkbox", { name: `বাছাই করুন: ${orderNo}` }).check();
  await admin.getByRole("button", { name: "নিশ্চিত", exact: true }).click();
  await says(admin, '১টি অর্ডার "নিশ্চিত" করা হয়েছে');
  await admin.getByRole("checkbox", { name: `বাছাই করুন: ${orderNo}` }).check();
  await admin.getByRole("link", { name: "প্রিন্ট" }).click();
  await expect(admin.locator("article")).toContainText("ফোনের কাস্টমার");
  await expect(admin.locator("article")).toContainText("৳৩৬০");

  await admin.goto("/admin/orders");
  const [download] = await Promise.all([admin.waitForEvent("download"), admin.getByRole("link", { name: "CSV নামান" }).click()]);
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  const csv = Buffer.concat(chunks).toString("utf8");
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain(orderNo);
  expect(csv).toContain("01911-223344");

  await admin.goto("/admin/backup");
  const [file] = await Promise.all([admin.waitForEvent("download"), admin.getByRole("link", { name: "ব্যাকআপ নামান" }).click()]);
  expect(file.suggestedFilename()).toMatch(/^birds-of-village-backup-\d{4}-\d\d-\d\d\.json$/);
  const backup = JSON.parse(readFileSync(await file.path(), "utf8")) as { tables: Record<string, Array<Record<string, unknown>>> };
  expect(backup.tables.orders!.map((order) => order.order_no)).toContain(orderNo);
  expect(backup.tables.settings!.length).toBeGreaterThan(0);
  expect(JSON.stringify(backup)).not.toMatch(/password_hash|token_hash/);
  await says(admin, "ব্যাকআপ নেমে গেছে");

  await admin.goto("/admin/customers?q=01911");
  await admin.getByRole("link", { name: /ফোনের কাস্টমার/ }).click();
  await says(admin, orderNo);
});
