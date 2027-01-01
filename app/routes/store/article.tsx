import { data, Link } from "react-router";
import { TwoLanguageText } from "~/components/store/markdown";
import { Picture } from "~/components/store/picture";
import { ProductGrid } from "~/components/store/product-card";
import { VideoTile } from "~/components/store/video";
import { Notice } from "~/components/ui";
import { mediaUrl } from "~/core/media";
import { embeddedProducts, inlineText, markdownText, parseMarkdown, readingMinutes } from "~/core/markdown";
import { toIso } from "~/core/dates";
import { useLocale } from "~/i18n";
import { breadcrumbs, layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { readSession } from "~/server/services/auth.server";
import { productsBySlugs } from "~/server/services/catalog.server";
import { getArticle } from "~/server/services/content.server";
import type { Route } from "./+types/article";

export async function loader({ context, params, request, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const kind = /\/blog\/[^/]+$/.test(url.pathname) ? ("blog" as const) : ("guide" as const);
  const session = await readSession(app, request);
  const detail = await getArticle(app, kind, params.slug, { includeHidden: session !== null });
  if (!detail) throw data(null, { status: 404 });
  const slugs = [...embeddedProducts(parseMarkdown(detail.article.body_bn)), ...embeddedProducts(parseMarkdown(detail.article.body_en))];
  return { ...detail, kind, embedded: await productsBySlugs(app, slugs), canEdit: session !== null };
}

export function meta({ matches, loaderData, params }: Route.MetaArgs) {
  const layout = layoutData(matches);
  if (!layout || !loaderData) return [];
  const { article, image, kind } = loaderData;
  const pick = (bn: string, en: string) => (layout.lang === "en" && en ? en : bn);
  const title = pick(article.title_bn, article.title_en);
  const base = kind === "blog" ? "/blog" : "/guides";
  const path = `${base}/${params.slug}`;
  const description = article.seo_description || pick(article.excerpt_bn, article.excerpt_en) || markdownText(pick(article.body_bn, article.body_en));
  return pageSeo({
    layout, path, title: article.seo_title || title, description, image, type: "article", hidden: article.status !== "published",
    jsonLd: [
      {
        "@type": "Article", headline: title, description, inLanguage: layout.lang === "en" && article.body_en ? "en" : "bn", dateModified: toIso(article.updated_at), ...(article.published_at ? { datePublished: toIso(article.published_at) } : {}),
        ...(image ? { image: `${layout.origin}${mediaUrl(image, 1200)}` } : {}), author: { "@type": "Organization", name: layout.site.settings.store.name }, publisher: { "@type": "Organization", name: layout.site.settings.store.name },
      },
      breadcrumbs(layout, [[kind === "blog" ? (layout.lang === "en" ? "Blog" : "ব্লগ") : layout.lang === "en" ? "Guides" : "গাইড", base], [title, path]]),
    ],
  });
}

/** Turns "Name: https://..." lines into links. Lines without an address stay as text. */
function Sources({ text }: { text: string }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
        const match = /^(.*?):?\s*(https?:\/\/\S+)$/.exec(line);
        return <li key={line}>{match ? <a href={match[2]} target="_blank" rel="noopener noreferrer" className="text-leaf-700 underline underline-offset-4">{match[1] || match[2]}</a> : line}</li>;
      })}
    </ul>
  );
}

export default function ArticlePage({ loaderData }: Route.ComponentProps) {
  const { t, to, pick, date } = useLocale();
  const { article, topic, image, products, videos, more, kind, embedded, canEdit } = loaderData;
  const body = pick(article.body_bn, article.body_en);
  const headings = parseMarkdown(body).flatMap((block) => (block.t === "h" && block.level === 2 ? [{ id: block.id, text: inlineText(block.c) }] : []));
  const guide = kind === "guide";
  return (
    <article className="wrap pt-8 lg:pt-12">
      {article.status !== "published" && <Notice tone="warn" className="mb-6">{t.common.preview}</Notice>}
      <header className="max-w-3xl">
        {topic && <Link to={to(`/guides?topic=${topic.slug}`)} className="text-ink-soft underline underline-offset-4 hover:text-leaf-700">{pick(topic.name_bn, topic.name_en)}</Link>}
        <h1 className="display mt-1 text-3xl sm:text-[2.7rem] sm:leading-[1.35]">{pick(article.title_bn, article.title_en)}</h1>
        <p className="mt-3 text-ink-soft">{t.guides.minutes(readingMinutes(body))}, {t.guides.updated} {date(article.updated_at)}{canEdit && <>, <Link to={`/admin/articles/${article.id}`} className="font-semibold text-leaf-700 underline underline-offset-4">{t.common.edit}</Link></>}</p>
      </header>
      {image && <Picture image={image} alt="" sizes="(min-width: 64rem) 48rem, 100vw" priority className="mt-6 aspect-video w-full max-w-3xl rounded-panel object-cover" />}
      <div className="mt-8 grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,42rem)_1fr]">
        <div>
          {guide && <Notice tone={article.review_status === "needs_review" ? "warn" : "info"} className="mb-7" title={t.guides.review[article.review_status]}>{t.guides.disclaimer}</Notice>}
          <TwoLanguageText bn={article.body_bn} en={article.body_en} products={embedded} />
          {article.sources && <section className="mt-10 border-t border-line pt-5 text-[1.02rem]"><h2 className="mb-2 font-semibold">{t.guides.sources}</h2><Sources text={article.sources} /></section>}
        </div>
        {headings.length > 2 && (
          <nav className="order-first lg:sticky lg:top-24 lg:order-none lg:self-start" aria-label={t.guides.contents}>
            <h2 className="mb-1.5 font-semibold">{t.guides.contents}</h2>
            <ul className="border-l-2 border-leaf-200">{headings.map((heading) => <li key={heading.id}><a href={`#${heading.id}`} className="block py-1.5 pl-4 leading-snug text-ink-soft hover:text-leaf-700">{heading.text}</a></li>)}</ul>
          </nav>
        )}
      </div>
      {products.length > 0 && <section className="mt-14"><h2 className="display mb-5 text-2xl">{t.guides.products}</h2><ProductGrid products={products} /></section>}
      {videos.length > 0 && <section className="mt-14"><h2 className="display mb-5 text-2xl">{t.guides.videos}</h2><ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{videos.map((video) => <li key={video.id}><VideoTile video={video} /></li>)}</ul></section>}
      {more.length > 0 && (
        <section className="mt-14">
          <h2 className="display mb-4 text-2xl">{t.guides.more}</h2>
          <ul className="grid gap-x-10 md:grid-cols-3">{more.map((item) => <li key={item.id} className="border-t-2 border-leaf-800 py-4"><Link to={to(`${guide ? "/guides" : "/blog"}/${item.slug}`)} className="text-lg leading-snug font-semibold hover:text-leaf-700">{pick(item.title_bn, item.title_en)}</Link></li>)}</ul>
        </section>
      )}
    </article>
  );
}
