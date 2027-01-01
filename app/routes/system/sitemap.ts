import { toIso } from "~/core/dates";
import { getApp } from "~/server/context.server";
import { getSettings } from "~/server/services/settings.server";
import type { Route } from "./+types/sitemap";

const escapeXml = (text: string) => text.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);

export async function loader({ context }: Route.LoaderArgs) {
  const app = getApp(context);
  type Row = { path: string; at: number | null };
  const [products, categories, articles, videos, pages, settings] = await Promise.all([
    app.db.all<Row>("SELECT '/product/' || slug AS path, updated_at AS at FROM products p WHERE status = 'published' AND EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active = 1) LIMIT 5000"),
    app.db.all<Row>("SELECT '/shop/' || slug AS path, NULL AS at FROM categories c WHERE is_visible = 1 AND EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id AND p.status = 'published')"),
    app.db.all<Row>("SELECT CASE kind WHEN 'blog' THEN '/blog/' ELSE '/guides/' END || slug AS path, updated_at AS at FROM articles WHERE status = 'published' LIMIT 5000"),
    app.db.all<Row>("SELECT '/videos/' || youtube_id AS path, NULL AS at FROM videos WHERE is_visible = 1 LIMIT 2000"),
    app.db.all<Row>("SELECT '/p/' || slug AS path, NULLIF(updated_at, 0) AS at FROM pages WHERE is_published = 1"),
    getSettings(app.db),
  ]);
  const rows: Row[] = [...["/", "/shop", "/guides", "/videos", "/faq", "/contact", "/track"].map((path) => ({ path, at: null })), ...categories, ...products, ...articles, ...videos, ...pages];
  const english = settings.language.englishEnabled;
  const entry = ({ path, at }: Row) => {
    const bn = escapeXml(`${app.origin}${path}`);
    const en = escapeXml(`${app.origin}/en${path === "/" ? "" : path}`);
    const links = english ? `<xhtml:link rel="alternate" hreflang="bn" href="${bn}"/><xhtml:link rel="alternate" hreflang="en" href="${en}"/>` : "";
    const when = at ? `<lastmod>${toIso(at).slice(0, 10)}</lastmod>` : "";
    return (english ? [bn, en] : [bn]).map((address) => `<url><loc>${address}</loc>${when}${links}</url>`).join("");
  };
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${rows.map(entry).join("")}</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
