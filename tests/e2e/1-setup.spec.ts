import { expect, test } from "@playwright/test";
import { newPerson, OWNER, rememberOwner, says, SETUP_TOKEN, signIn } from "./people";

test("a brand-new website opens for visitors and admits what is missing", async ({ browser }) => {
  const page = await newPerson(browser);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("প্রয়োজন যতটুকু, কিনুন ততটুকু");
  await page.goto("/shop");
  await expect(page.getByText(/এখনো|নেই/).first()).toBeVisible();
  // Drafts that wait for the owner must not be public.
  expect((await page.goto("/p/returns"))?.status()).toBe(404);
  await page.goto("/guides");
  await expect(page.locator("a[href^='/guides/']").filter({ hasText: "নতুন পাখি ঘরে আনার পর" })).toHaveCount(0);
});

test("only the person with the setup token can create the owner account", async ({ browser }) => {
  const page = await newPerson(browser, { viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false });
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/setup$/);
  const fill = async (token: string, password = OWNER.password) => {
    await page.getByLabel("সেটআপ টোকেন").fill(token);
    await page.getByLabel("আপনার নাম").fill(OWNER.name);
    await page.getByLabel("ইমেইল").fill(OWNER.email);
    await page.getByLabel("নতুন পাসওয়ার্ড").fill(password);
    await page.getByLabel("পাসওয়ার্ড আবার লিখুন").fill(password);
    await page.getByRole("button", { name: "অ্যাকাউন্ট বানান" }).click();
  };
  await fill("wrong-token-0000000000");
  await expect(page.getByRole("alert")).toContainText("মেলেনি");
  await fill(SETUP_TOKEN, "short");
  await expect(page.getByText(/১০/).first()).toBeVisible();
  await expect(page).toHaveURL(/setup/);
  await fill(SETUP_TOKEN);
  await expect(page.getByRole("heading", { name: `আসসালামু আলাইকুম, ${OWNER.name}` })).toBeVisible();
  await expect(page.getByText("দোকান খোলার আগে যা যা বাকি")).toBeVisible();
  await rememberOwner(page);

  // The page closes behind the first owner, and the token cannot be used twice.
  const stranger = await newPerson(browser);
  await stranger.goto("/admin/setup");
  await expect(stranger).toHaveURL(/\/admin\/login$/);
  await stranger.goto("/admin/setup?recover=1");
  await stranger.getByLabel("সেটআপ টোকেন").fill(SETUP_TOKEN);
  await stranger.getByLabel("ইমেইল").fill(OWNER.email);
  await stranger.getByLabel("নতুন পাসওয়ার্ড").fill("Another-Pass-2027");
  await stranger.getByLabel("পাসওয়ার্ড আবার লিখুন").fill("Another-Pass-2027");
  await stranger.getByRole("button", { name: "পাসওয়ার্ড বদলান" }).click();
  await expect(stranger.getByRole("alert")).toBeVisible();
});

test("signing in rejects a wrong password and returns to the page that was asked for", async ({ browser }) => {
  const page = await newPerson(browser);
  await page.goto("/admin/settings/delivery");
  await expect(page).toHaveURL(/\/admin\/login\?next=/);
  await page.getByLabel("ইমেইল").fill(OWNER.email);
  await page.getByLabel("পাসওয়ার্ড").fill("not-the-password");
  await page.getByRole("button", { name: "সাইন ইন করুন" }).click();
  await expect(page.getByRole("alert")).toContainText("ইমেইল বা পাসওয়ার্ড মেলেনি");
  await page.getByLabel("পাসওয়ার্ড").fill(OWNER.password);
  await page.getByRole("button", { name: "সাইন ইন করুন" }).click();
  await expect(page).toHaveURL(/\/admin\/settings\/delivery$/);

  // Signing out ends the session on the server, not only in the browser.
  const cookies = await page.context().cookies();
  await page.goto("/admin/account");
  await page.getByText("সব মেনু").click();
  await page.getByRole("button", { name: "সাইন আউট", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.context().addCookies(cookies);
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login/);

  // A link from outside cannot use the sign-in page to send the owner to another website.
  await page.goto("/admin/login?next=https://evil.example/admin");
  await signIn(page, OWNER);
  await expect(page).toHaveURL(/localhost:\d+\/admin$/);
  await says(page, "এখন যা করতে হবে");
});
