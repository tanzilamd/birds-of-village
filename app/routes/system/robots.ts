import { getApp } from "~/server/context.server";
import type { Route } from "./+types/robots";

/** Preview copies ask search engines to stay away, so only the real shop is ever listed. */
export function loader({ context }: Route.LoaderArgs) {
  const { env, origin } = getApp(context);
  const lines = env.APP_ENV === "production"
    ? ["User-agent: *", "Disallow: /admin", "Disallow: /cart", "Disallow: /checkout", "Disallow: /order", "Disallow: /en/cart", "Disallow: /en/checkout", "Disallow: /en/order", "", `Sitemap: ${origin}/sitemap.xml`]
    : ["User-agent: *", "Disallow: /"];
  return new Response(`${lines.join("\n")}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
