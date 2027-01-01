/**
 * Public pages are the same for everyone, so a finished page is kept at the nearest Cloudflare location
 * and reused. That keeps the shop fast on slow phones and keeps the free plan's CPU limit out of reach
 * even when a new video sends many visitors at once.
 *
 * A stored page is only used while three things match: the build, the content version (raised by every
 * change in the dashboard and by every order) and the hour (so scheduled banners start and stop).
 */
const HOUR_MS = 3_600_000;

/** Pages that depend on the visitor, or that must always be fresh. */
const PRIVATE = /^\/(admin|cart|checkout|order|track|api)(\/|\.data|$)/;

/** Only these query fields change what a public page shows. Others, such as fbclid, are ignored. */
const KNOWN_FIELDS = ["q", "bird", "sort", "stock", "sale", "page", "topic", "_routes", "index"];

/** Longer values are answered but not stored. Cutting them would let two different pages share one copy. */
const LONGEST_STORED_VALUE = 300;

export interface PublicPage {
  key: Request;
  tag: string;
}

export function publicPage(request: Request, options: { build: string; version: string; now: number }): PublicPage | null {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/en(?=\/|\.data|$)/, "") || "/";
  if (PRIVATE.test(path)) return null;
  const key = new URL(url.pathname, url.origin);
  for (const field of KNOWN_FIELDS) {
    const value = url.searchParams.get(field);
    if (value === null) continue;
    if (value.length > LONGEST_STORED_VALUE) return null;
    key.searchParams.set(field, value);
  }
  const stamp = `${options.build}-${options.version}-${Math.floor(options.now / HOUR_MS)}`;
  key.searchParams.set("__v", stamp);
  return { key: new Request(key), tag: `W/"${stamp}"` };
}

/**
 * A second copy inside the running Worker. Cloudflare promises a working edge store only on a custom
 * domain, and a new shop starts on a workers.dev address. The oldest page makes room for the newest,
 * and outdated ones never match again.
 */
const nearby = new Map<string, { body: ArrayBuffer; status: number; headers: Headers }>();
const MOST_PAGES = 60;
const LARGEST_PAGE = 400_000;

const store = (): Cache | null => (typeof caches === "undefined" ? null : ((caches as unknown as { default?: Cache }).default ?? null));

export async function readStored(page: PublicPage): Promise<Response | null> {
  const near = nearby.get(page.key.url);
  if (near) return new Response(near.body, { status: near.status, headers: near.headers });
  try {
    return (await store()?.match(page.key)) ?? null;
  } catch {
    return null;
  }
}

export async function writeStored(page: PublicPage, response: Response): Promise<void> {
  const { status } = response;
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "public, max-age=3600");
  try {
    const body = await response.arrayBuffer();
    if (body.byteLength <= LARGEST_PAGE) {
      if (nearby.size >= MOST_PAGES) nearby.delete(nearby.keys().next().value!);
      nearby.set(page.key.url, { body, status, headers });
    }
    await store()?.put(page.key, new Response(body, { status, headers }));
  } catch {
    // Storing is only an optimisation. The visitor already has the page.
  }
}

/** Pictures are only kept at the edge, with the lifetime they bring themselves. */
export async function readPicture(address: string): Promise<Response | null> {
  try {
    return (await store()?.match(new Request(address))) ?? null;
  } catch {
    return null;
  }
}

export async function writePicture(address: string, response: Response): Promise<void> {
  try {
    await store()?.put(new Request(address), response);
  } catch {
    // The visitor already has the picture.
  }
}
