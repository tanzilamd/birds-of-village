import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";

export const OWNER = { name: "মালিক আপা", email: "owner@example.test", password: "Shalik-Pakhi-2027" };
export const STAFF = { name: "কর্মী ভাই", email: "staff@example.test", password: "Moyna-Pakhi-2027" };
export const SETUP_TOKEN = "e2e-setup-token-0123456789";
export const CUSTOMER = { name: "রহিমা বেগম", phone: "০১৭১২-৩৪৫৬৭৮", district: "dhaka", address: "বাড়ি ৫, রোড ৭, ধানমন্ডি" };

const STATE = ".wrangler/e2e/owner.json";

/** YouTube is not reachable from every test machine, and tests should not depend on it. */
async function withoutYouTube(context: BrowserContext) {
  await context.route(/ytimg\.com|youtube(-nocookie)?\.com/, (route) => route.fulfill({ contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg' width='16' height='9'/>" }));
}

/** Any script error or blocked resource in the browser fails the test it happened in. */
export function watch(page: Page): Page {
  page.on("pageerror", (error) => expect.soft(error.message, "script error").toBe(""));
  page.on("console", (message) => {
    if (message.type() === "error" && !/status of (4\d\d|503)/.test(message.text())) expect.soft(message.text(), "console error").toBe("");
  });
  return page;
}

export async function newPerson(browser: Browser, options: Parameters<Browser["newContext"]>[0] = {}): Promise<Page> {
  const context = await browser.newContext({ ...test.info().project.use, ...options });
  await withoutYouTube(context);
  return watch(await context.newPage());
}

export const customer = (browser: Browser) => newPerson(browser);

/** The owner works on a computer in most tests, signed in once and remembered. */
export const owner = (browser: Browser, size = { width: 1280, height: 900 }) => newPerson(browser, { viewport: size, isMobile: size.width < 700, hasTouch: size.width < 700, storageState: STATE });

export const rememberOwner = (page: Page) => page.context().storageState({ path: STATE });

export async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto("/admin/login");
  await page.getByLabel("ইমেইল").fill(who.email);
  await page.getByLabel("পাসওয়ার্ড").fill(who.password);
  await page.getByRole("button", { name: "সাইন ইন করুন" }).click();
}

/** The text is somewhere on the screen. Copies that only show on another screen size are ignored. */
export const says = (page: Page, text: string | RegExp, why?: string) => expect(page.getByText(text).filter({ visible: true }).first(), why).toBeVisible();

export async function addToCart(page: Page, address: string, size?: string) {
  await page.goto(address);
  if (size) await page.getByText(size, { exact: true }).first().click();
  await page.getByRole("button", { name: "কার্টে যোগ করুন", exact: true }).click();
  await says(page, "কার্টে যোগ হয়েছে");
}

export async function fillCheckout(page: Page, person = CUSTOMER) {
  await page.getByLabel("নাম", { exact: true }).fill(person.name);
  await page.getByLabel("মোবাইল নম্বর").fill(person.phone);
  await page.getByLabel("জেলা").selectOption(person.district);
  await page.getByLabel("পুরো ঠিকানা").fill(person.address);
}

/** Places the order and returns its number. */
export async function placeOrder(page: Page): Promise<string> {
  await page.getByRole("button", { name: "অর্ডার নিশ্চিত করুন" }).click();
  await expect(page.getByText("অর্ডার পেয়েছি, ধন্যবাদ!")).toBeVisible();
  const number = page.url().match(/BV-\d{4}-\d{4}/)?.[0];
  expect(number).toBeTruthy();
  return number!;
}
