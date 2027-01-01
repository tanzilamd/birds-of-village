import type { ExecutionContext, ScheduledController } from "@cloudflare/workers-types";
import { createRequestHandler, RouterContextProvider } from "react-router";
import { type App, appContext, type Env, nonceContext } from "~/server/context.server";
import { randomString } from "~/server/crypto.server";
import { Db } from "~/server/db.server";
import { publicPage, readPicture, readStored, writePicture, writeStored } from "~/server/edge-cache.server";
import { applySecurityHeaders, isSameSite } from "~/server/http.server";
import { ensureSchema } from "~/server/migrate.server";
import { hasAdminCookie } from "~/server/services/auth.server";
import { runHourly } from "~/server/services/maintenance.server";
import { serveMedia } from "~/server/services/media.server";
import { bumpContent, contentVersion } from "~/server/services/settings.server";

type Website = { handle: ReturnType<typeof createRequestHandler>; version: string };
let website: Website | null = null;

/**
 * The pages are loaded once per Worker instance. Giving React Router a function instead would make
 * it rebuild its whole route table on every request, which costs 1 to 3 ms of the 10 ms that the
 * free plan allows. While developing, the function form is needed so edits show up at once.
 */
async function loadWebsite(): Promise<Website> {
  if (website) return website;
  const load = () => import("virtual:react-router/server-build");
  const build = await load();
  const loaded = { handle: createRequestHandler(import.meta.env.DEV ? load : build, import.meta.env.MODE), version: build.assets.version };
  if (!import.meta.env.DEV) website = loaded;
  return loaded;
}

const NONCE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

function makeApp(env: Env, ctx: ExecutionContext, origin: string, ip: string): App {
  return { env, db: new Db(env.DB), origin, ip, now: Date.now(), later: (work) => ctx.waitUntil(work) };
}

const text = (status: number, message: string) => new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

async function respond(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const nonce = randomString(24, NONCE_CHARS);
  const secure = url.protocol === "https:";
  const app = makeApp(env, ctx, url.origin, request.headers.get("CF-Connecting-IP") ?? "local");

  const finish = (response: Response): Response => {
    const headers = new Headers(response.headers);
    // A stored page keeps the policy it was made with, because its scripts carry that nonce.
    if (!headers.has("Content-Security-Policy")) applySecurityHeaders(headers, { nonce, secure, isHtml: (headers.get("Content-Type") ?? "").includes("text/html") });
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };

  if (!isSameSite(request)) return finish(text(403, "This request did not come from this website."));

  if (url.pathname.startsWith("/media/")) {
    const address = `${url.origin}${url.pathname}`;
    const stored = await readPicture(address);
    if (stored) return stored;
    await ensureSchema(app.db);
    const response = await serveMedia(app, url.pathname.slice("/media/".length));
    if (response.ok) {
      const copy = response.clone();
      ctx.waitUntil(writePicture(address, copy));
    }
    return finish(response);
  }

  await ensureSchema(app.db);
  const { handle, version } = await loadWebsite();

  // A signed-in owner always sees live pages, including drafts and edit links. So does a developer.
  const page = import.meta.env.DEV || hasAdminCookie(request) ? null : publicPage(request, { build: version, version: await contentVersion(app.db), now: app.now });
  if (page) {
    if (request.headers.get("If-None-Match") === page.tag) {
      // No security policy header here: the browser must keep the one that matches its stored copy.
      return new Response(null, { status: 304, headers: { ETag: page.tag, "Cache-Control": "private, no-cache" } });
    }
    const stored = await readStored(page);
    if (stored) {
      const headers = new Headers(stored.headers);
      headers.set("Cache-Control", "private, no-cache");
      headers.set("X-Edge-Cache", "hit");
      return new Response(stored.body, { status: stored.status, headers });
    }
  }

  const context = new RouterContextProvider();
  context.set(appContext, app);
  context.set(nonceContext, nonce);
  const response = finish(await handle(request, context));

  // Any successful change in the dashboard makes every stored page out of date before the owner's
  // browser gets its answer, so the shop shows the change at once.
  if (request.method !== "GET" && response.status < 400 && url.pathname.startsWith("/admin")) await bumpContent(app.db).run();

  if (page && response.status === 200 && !response.headers.has("Set-Cookie")) {
    response.headers.set("ETag", page.tag);
    response.headers.set("Cache-Control", "private, no-cache");
    ctx.waitUntil(writeStored(page, response.clone()));
  } else if (!response.headers.has("Cache-Control")) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      return await respond(request, env, ctx);
    } catch (error) {
      console.error("Request failed:", error instanceof Error ? error.stack : "unknown error");
      return text(500, "কিছু একটা সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।\nSomething went wrong. Please try again in a moment.");
    }
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const db = new Db(env.DB);
    await ensureSchema(db);
    const origin = (await db.first<{ value: string }>("SELECT value FROM meta WHERE key = 'site_origin'"))?.value ?? "";
    const report = await runHourly({ ...makeApp(env, ctx, origin, "cron"), now: controller.scheduledTime });
    console.log("Hourly job:", JSON.stringify(report));
  },
};
