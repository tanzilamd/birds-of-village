import { expect, type Page, test } from "@playwright/test";
import { customer, owner, says } from "./people";

/** Draws a picture in the browser, so the tests need no photo file. */
async function photo(page: Page, color: string): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const address = await page.evaluate((fill) => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [2000, 1500];
    const brush = canvas.getContext("2d")!;
    brush.fillStyle = fill;
    brush.fillRect(0, 0, 2000, 1500);
    brush.fillStyle = "#fff";
    brush.arc(1000, 750, 420, 0, Math.PI * 2);
    brush.fill();
    return canvas.toDataURL("image/png");
  }, color);
  return { name: "photo.png", mimeType: "image/png", buffer: Buffer.from(address.split(",")[1]!, "base64") };
}

test("the owner sets contact, delivery charges and bKash", async ({ browser }) => {
  const page = await owner(browser);
  await page.goto("/admin/settings");
  await page.getByLabel("ফোন নম্বর").fill("০১৮১২৩৪৫৬৭৮");
  await page.getByLabel("WhatsApp নম্বর").fill("+880 1812-345678");
  await page.getByRole("button", { name: "সেভ করুন" }).click();
  await says(page, "সেটিংস সেভ হয়েছে");

  await page.goto("/admin/settings/delivery");
  await expect(page.getByText("চার্জ দেওয়া বাকি")).toBeVisible();
  for (const [zone, fee] of [["ঢাকা জেলা", "৬০"], ["ঢাকার বাইরে", "120"]] as const) {
    const row = page.locator("details", { has: page.locator("summary", { hasText: zone }) }).first();
    await row.getByLabel("ডেলিভারি চার্জ (৳)").fill(fee);
    if (fee === "120") await row.getByLabel("কত টাকার বেশি হলে ফ্রি (৳)").fill("2000");
    await row.getByRole("button", { name: "সেভ করুন" }).click();
    await says(page, new RegExp(`${zone}: চার্জ`));
  }
  await expect(page.getByText("চার্জ দেওয়া বাকি")).toHaveCount(0);

  await page.goto("/admin/settings/payments");
  const bkash = page.locator("section", { has: page.getByRole("heading", { name: "bKash" }) });
  await bkash.getByLabel("চালু").check();
  await bkash.getByRole("button", { name: "সেভ করুন" }).click();
  await expect(bkash.getByText("চালু করতে নিজের নম্বর দিন")).toBeVisible();
  await bkash.getByLabel("আপনার নম্বর").fill("01812345678");
  await bkash.getByRole("button", { name: "সেভ করুন" }).click();
  await says(page, "bKash চালু আছে");
});

test("the owner adds a product with sizes and a photo, and customers see it at once", async ({ browser }) => {
  const page = await owner(browser);
  const shopper = await customer(browser);
  // Fill the shared page cache first, so the test proves that publishing refreshes it.
  await shopper.goto("/shop");

  await page.goto("/admin/products/new");
  await page.getByLabel("পণ্যের নাম").fill("পরীক্ষার দানা মিক্স");
  await page.getByLabel("ক্যাটাগরি").selectOption({ label: "বাজরিগারের খাবার" });
  await page.getByLabel("এক লাইনের পরিচয়").fill("পরীক্ষার জন্য বানানো পণ্য");
  await page.getByRole("checkbox", { name: "বাজরিগার" }).check({ force: true });
  await page.getByLabel(/আমি নিশ্চিত, এই পাখিগুলোর জন্য/).check();
  const sizes = page.locator("section", { has: page.getByRole("heading", { name: "সাইজ, দাম ও স্টক" }) });
  await sizes.getByLabel("সাইজ বা ওজন").fill("৫০০ গ্রাম");
  await sizes.getByRole("button", { name: "আরেকটি সাইজ যোগ করুন" }).click();
  await sizes.getByLabel("সাইজ বা ওজন").nth(1).fill("১ কেজি");
  await sizes.getByLabel("দাম", { exact: true }).nth(1).fill("২২০");
  await sizes.getByLabel("ছাড়ের দাম").nth(1).fill("২০০");
  await sizes.getByLabel("স্টক", { exact: true }).nth(1).fill("৩");

  // A size without a price cannot be published.
  await page.getByRole("button", { name: "প্রকাশ করুন" }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page).toHaveURL(/products\/new$/);
  await sizes.getByLabel("দাম", { exact: true }).first().fill("115");
  await sizes.getByLabel("স্টক", { exact: true }).first().fill("20");

  await page.getByLabel("পণ্যের ছবি").setInputFiles([await photo(page, "#2f86c1"), await photo(page, "#dd5f38")]);
  await expect(page.locator("section img")).toHaveCount(2, { timeout: 30_000 });

  await page.getByRole("textbox", { name: "বিস্তারিত বিবরণ" }).fill("## কী আছে\n\nপরীক্ষার **মিশ্র দানা**।");
  await page.getByRole("button", { name: "দেখে নিন" }).click();
  await expect(page.getByRole("heading", { name: "কী আছে" })).toBeVisible();
  await page.getByLabel("উপাদান", { exact: true }).fill("যাচাই না করা উপাদান");
  await page.getByRole("button", { name: "প্রকাশ করুন" }).click();
  await expect(page).toHaveURL(/\/admin\/products\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: "পরীক্ষার দানা মিক্স" })).toBeVisible();

  await shopper.goto("/shop");
  await shopper.getByRole("link", { name: "পরীক্ষার দানা মিক্স" }).first().click();
  await expect(shopper.getByRole("heading", { level: 1 })).toHaveText("পরীক্ষার দানা মিক্স");
  await expect(shopper.getByText("৳২০০").first()).toBeVisible();
  const picture = shopper.locator("main img").first();
  await expect(picture).toBeVisible();
  expect(await picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBeGreaterThan(300);
  // Ingredients were typed in but not ticked as checked, so customers must not see them.
  await expect(shopper.getByText("যাচাই না করা উপাদান")).toHaveCount(0);

  // Large photos arrive as small files, one for each screen size.
  const upload = await shopper.request.get((await picture.getAttribute("src"))!);
  expect(upload.headers()["content-type"]).toMatch(/image\/(webp|jpeg)/);
  expect(upload.headers()["cache-control"]).toContain("immutable");
  expect((await upload.body()).length).toBeLessThan(150_000);
});

test("a second product comes from a CSV file, as a draft", async ({ browser }) => {
  const page = await owner(browser);
  await page.goto("/admin/products/import");
  const csv = "\uFEFFname_bn,category,size_bn,price,stock,species,checked\n" + "রঙিন হাঁড়ি,ব্রিডিং সামগ্রী,ছোট,৯০,১৫,বাজরিগার,yes\n" + "রঙিন হাঁড়ি,ব্রিডিং সামগ্রী,বড়,130,8,বাজরিগার,yes\n";
  const file = (text: string) => ({ name: "products.csv", mimeType: "text/csv", buffer: Buffer.from(text) });
  await page.locator("input[type=file]").setInputFiles(file(csv.replace("৯০", "নব্বই")));
  await page.getByRole("button", { name: "মিলিয়ে দেখুন" }).click();
  await expect(page.getByText("আগে এগুলো ফাইলে ঠিক করুন")).toBeVisible();
  await expect(page.getByRole("button", { name: "ঠিক আছে, যোগ করুন" })).toHaveCount(0);
  await page.getByRole("link", { name: "অন্য ফাইল দিন" }).click();
  await page.locator("input[type=file]").setInputFiles(file(csv));
  await page.getByRole("button", { name: "মিলিয়ে দেখুন" }).click();
  await expect(page.getByText("১টি নতুন পণ্য")).toBeVisible();
  await page.getByRole("button", { name: "ঠিক আছে, যোগ করুন" }).click();
  await expect(page.getByText("১টি নতুন পণ্য যোগ হয়েছে")).toBeVisible();

  await page.getByRole("link", { name: "খসড়াগুলো দেখে প্রকাশ করুন" }).click();
  await page.getByRole("checkbox", { name: "বাছাই করুন: রঙিন হাঁড়ি" }).check();
  await page.getByRole("button", { name: "প্রকাশ", exact: true }).click();
  await expect(page.getByText("১টি পণ্য বদলেছে")).toBeVisible();
  const shopper = await customer(browser);
  await shopper.goto("/shop?bird=budgerigar");
  await expect(shopper.getByRole("link", { name: "রঙিন হাঁড়ি" }).first()).toBeVisible();
  await shopper.goto("/shop?q=হাড়ি");
  await expect(shopper.getByRole("link", { name: "রঙিন হাঁড়ি" }).first(), "search forgives a missing chandrabindu").toBeVisible();
});
