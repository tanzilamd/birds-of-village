import { expect, test } from "@playwright/test";
import { owner, says } from "./people";

test("public pages are stored, checked cheaply and replaced at once after a change", async ({ browser, playwright, baseURL }) => {
  const visitor = await playwright.request.newContext({ baseURL });
  const other = await playwright.request.newContext({ baseURL });
  const first = await visitor.get("/faq");
  expect(first.headers()["cache-control"]).toBe("private, no-cache");
  await expect.poll(async () => (await other.get("/faq?fbclid=from-facebook")).headers()["x-edge-cache"]).toBe("hit");
  const unchanged = await other.get("/faq", { headers: { "If-None-Match": first.headers().etag! } });
  expect(unchanged.status()).toBe(304);

  const admin = await owner(browser);
  await admin.goto("/admin/faqs");
  const question = "পাতা কি সঙ্গে সঙ্গে বদলায়?";
  await admin.getByLabel("প্রশ্ন", { exact: true }).last().fill(question);
  await admin.getByLabel("উত্তর", { exact: true }).last().fill("হ্যাঁ, সেভ করলেই।");
  await admin.getByRole("button", { name: "সেভ করুন" }).last().click();
  await says(admin, "সেভ হয়েছে");
  const changed = await other.get("/faq", { headers: { "If-None-Match": first.headers().etag! } });
  expect(changed.status()).toBe(200);
  expect(await changed.text()).toContain(question);

  // What the signed-in owner sees is never kept for other people.
  await admin.goto("/faq");
  expect((await admin.context().request.get("/faq")).headers()["cache-control"]).toBe("private, no-store");
  await admin.close();
});

test("pages about one visitor are never stored", async ({ playwright, baseURL }) => {
  const visitor = await playwright.request.newContext({ baseURL });
  for (const address of ["/cart", "/track", "/en/cart", "/admin/login", "/cart.data"]) {
    for (let visit = 0; visit < 2; visit += 1) {
      const response = await visitor.get(address);
      expect(response.headers()["cache-control"], address).toBe("private, no-store");
      expect(response.headers()["x-edge-cache"], address).toBeUndefined();
    }
  }
});
