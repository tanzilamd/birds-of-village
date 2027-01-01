import { afterEach, describe, expect, it, vi } from "vitest";
import { fromBase64, toBase64 } from "~/server/crypto.server";
import { publicPage, readPicture, readStored, writePicture, writeStored } from "~/server/edge-cache.server";

const NOW = Date.UTC(2027, 0, 1, 4, 10);
const page = (address: string, options: Partial<{ build: string; version: string; now: number }> = {}, init?: RequestInit) =>
  publicPage(new Request(new URL(address, "https://shop.example"), init), { build: "b1", version: "7", now: NOW, ...options });
const key = (address: string, options = {}) => page(address, options)?.key.url;

describe("stored public pages", () => {
  it("ignore tracking fields and the order of the rest", () => {
    expect(key("/shop?bird=budgerigar&fbclid=abc&utm_source=fb")).toBe(key("/shop?bird=budgerigar"));
    expect(key("/shop?sort=new&bird=budgerigar")).toBe(key("/shop?bird=budgerigar&sort=new"));
  });

  it("are separate for every field that changes the page", () => {
    const addresses = ["/shop", "/shop?q=a", "/shop?bird=a", "/shop?sort=new", "/shop?stock=1", "/shop?sale=1", "/shop?page=2", "/en/shop", "/shop.data", "/shop.data?_routes=root", "/guides?topic=a"];
    expect(new Set(addresses.map((address) => key(address))).size).toBe(addresses.length);
  });

  it("are out of date after a change, a new release or the turn of the hour", () => {
    const now = page("/shop")!;
    expect(page("/shop", { version: "8" })!.tag).not.toBe(now.tag);
    expect(page("/shop", { build: "b2" })!.tag).not.toBe(now.tag);
    expect(page("/shop", { now: NOW + 3_600_000 })!.tag).not.toBe(now.tag);
    expect(page("/shop", { now: NOW + 60_000 })!.tag).toBe(now.tag);
  });

  it("never include pages that depend on the visitor", () => {
    for (const address of ["/cart", "/checkout", "/order/BV-1", "/track", "/admin", "/admin/orders", "/admin.data", "/cart.data", "/api/health", "/en/cart", "/en/order/BV-1", "/en/track.data"]) expect(page(address), address).toBeNull();
    expect(page("/shop", {}, { method: "POST" })).toBeNull();
    expect(page("/ordering-guide"), "a page whose name only starts the same way").not.toBeNull();
  });

  it("are never shared between two long searches that start the same way", () => {
    const long = "a".repeat(301);
    expect(page(`/shop?q=${long}1`)).toBeNull();
    expect(key(`/shop?q=${"a".repeat(200)}1`)).not.toBe(key(`/shop?q=${"a".repeat(200)}2`));
  });
});

describe("keeping them", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (body: string) => new Response(body, { headers: { "Content-Type": "text/html", "Cache-Control": "private, no-cache" } });
  const edgeStore = () => {
    const kept = new Map<string, Response>();
    vi.stubGlobal("caches", { default: { match: async (request: Request) => kept.get(request.url)?.clone(), put: async (request: Request, response: Response) => void kept.set(request.url, response) } });
    return kept;
  };

  it("works without an edge store, as may be the case on a workers.dev address", async () => {
    const shop = page("/shop?q=nearby")!;
    expect(await readStored(shop)).toBeNull();
    await writeStored(shop, answer("first"));
    for (let visit = 0; visit < 2; visit += 1) expect(await (await readStored(shop))!.text()).toBe("first");
    expect(await readStored(page("/shop?q=nearby", { version: "8" })!), "after a change").toBeNull();
  });

  it("lets the oldest page go and leaves very large ones to the edge store", async () => {
    const edge = edgeStore();
    const numbered = (i: number) => page(`/shop?q=number-${i}`)!;
    for (let i = 0; i <= 60; i += 1) await writeStored(numbered(i), answer(String(i)));
    expect(await (await readStored(numbered(0)))!.text(), "still at the edge").toBe("0");
    const large = page("/guides?q=large")!;
    await writeStored(large, answer("a".repeat(400_001)));
    expect(await readStored(large)).not.toBeNull();
    edge.clear();
    expect(await readStored(numbered(0))).toBeNull();
    expect(await readStored(large)).toBeNull();
    expect(await (await readStored(numbered(60)))!.text()).toBe("60");
  });

  it("gives pictures back with the lifetime they came with", async () => {
    edgeStore();
    const address = "https://shop.example/media/d1-400.webp";
    expect(await readPicture(address)).toBeNull();
    await writePicture(address, new Response("picture", { headers: { "Cache-Control": "public, max-age=31536000, s-maxage=3600, immutable" } }));
    expect((await readPicture(address))!.headers.get("Cache-Control")).toContain("max-age=31536000");
  });
});

it("pictures survive the trip through base64", () => {
  const bytes = Uint8Array.from({ length: 70_001 }, (_, i) => (i * 7) % 256);
  expect(fromBase64(toBase64(bytes))).toEqual(bytes);
  expect(toBase64(new Uint8Array())).toBe("");
});
