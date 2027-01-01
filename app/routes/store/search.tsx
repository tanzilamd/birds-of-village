import { Form, Link } from "react-router";
import { EmptyShelf } from "~/components/store/empty";
import { ProductGrid } from "~/components/store/product-card";
import { VideoTile } from "~/components/store/video";
import { Button, inputClass } from "~/components/ui";
import { cleanLine } from "~/core/text";
import { useLocale } from "~/i18n";
import { layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { listProducts } from "~/server/services/catalog.server";
import { listArticles, listVideos } from "~/server/services/content.server";
import type { Route } from "./+types/search";

export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const query = cleanLine(url.searchParams.get("q") ?? "").slice(0, 80);
  if (!query) return { query, products: [], productTotal: 0, articles: [], videos: [] };
  const [products, articles, videos] = await Promise.all([listProducts(app, { query, pageSize: 8 }), listArticles(app, { kind: null, query, pageSize: 6 }), listVideos(app, { query, pageSize: 6 })]);
  return { query, products: products.products, productTotal: products.total, articles: articles.articles, videos: videos.videos };
}

export const meta = ({ matches, loaderData }: Route.MetaArgs) => {
  const layout = layoutData(matches);
  return pageSeo({ layout, path: "/search", title: loaderData?.query || (layout?.lang === "en" ? "Search" : "খুঁজুন"), hidden: true });
};

export default function SearchPage({ loaderData }: Route.ComponentProps) {
  const { t, to, pick } = useLocale();
  const { query, products, productTotal, articles, videos } = loaderData;
  const nothing = !products.length && !articles.length && !videos.length;
  return (
    <div className="wrap pt-8">
      <h1 className="display text-3xl">{query ? t.search.for(query) : t.search.title}</h1>
      <Form className="mt-5 flex max-w-xl gap-2" role="search">
        <label htmlFor="search-page" className="sr-only">{t.search.start}</label>
        <input id="search-page" name="q" type="search" defaultValue={query} key={query} maxLength={80} placeholder={t.nav.searchHint} className={inputClass} />
        <Button>{t.nav.search}</Button>
      </Form>
      {query && nothing && <EmptyShelf title={t.search.none} text={t.search.noneText} to={to("/shop")} label={t.common.goShop} />}
      {products.length > 0 && (
        <section className="mt-10">
          <div className="mb-5 flex items-end justify-between gap-4"><h2 className="text-2xl font-semibold">{t.search.products}</h2>{productTotal > products.length && <Link to={to(`/shop?q=${encodeURIComponent(query)}`)} className="font-semibold text-leaf-700 underline underline-offset-4">{t.common.seeAll}</Link>}</div>
          <ProductGrid products={products} />
        </section>
      )}
      {articles.length > 0 && <section className="mt-12"><h2 className="mb-3 text-2xl font-semibold">{t.search.guides}</h2><ul>{articles.map((article) => <li key={article.id} className="border-t border-line py-4"><Link to={to(`/${article.kind === "blog" ? "blog" : "guides"}/${article.slug}`)} className="text-lg font-semibold hover:text-leaf-700">{pick(article.title_bn, article.title_en)}</Link><p className="mt-1 line-clamp-2 text-ink-soft">{pick(article.excerpt_bn, article.excerpt_en)}</p></li>)}</ul></section>}
      {videos.length > 0 && <section className="mt-12"><h2 className="mb-5 text-2xl font-semibold">{t.search.videos}</h2><ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{videos.map((video) => <li key={video.id}><VideoTile video={video} /></li>)}</ul></section>}
    </div>
  );
}
