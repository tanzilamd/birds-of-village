import { data, Form, Link } from "react-router";
import { EmptyShelf } from "~/components/store/empty";
import { Picture } from "~/components/store/picture";
import { Button, cx, inputClass, PageLinks } from "~/components/ui";
import { cleanLine, truncate } from "~/core/text";
import { pageNumber } from "~/core/validation";
import { useLocale } from "~/i18n";
import { layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { listArticles, listTopics } from "~/server/services/content.server";
import type { Route } from "./+types/articles";

const PAGE_SIZE = 12;

/** One module serves both /guides and /blog. Only the kind and the words differ. */
export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const kind = /\/blog$/.test(url.pathname) ? ("blog" as const) : ("guide" as const);
  const query = cleanLine(url.searchParams.get("q") ?? "").slice(0, 80);
  const topic = cleanLine(url.searchParams.get("topic") ?? "").slice(0, 80);
  const page = pageNumber(url);
  const topics = (await listTopics(app.db)).filter((item) => item.guides > 0);
  const { articles, total } = await listArticles(app, { kind, topic, query, page, pageSize: PAGE_SIZE });
  return data({ kind, query, topic, page, topics: kind === "guide" ? topics : [], articles, total });
}

export function meta({ matches, loaderData }: Route.MetaArgs) {
  const layout = layoutData(matches);
  if (!layout || !loaderData) return [];
  const blog = loaderData.kind === "blog";
  const en = layout.lang === "en";
  return pageSeo({
    layout, path: blog ? "/blog" : "/guides", title: blog ? (en ? "Blog" : "ব্লগ") : en ? "Bird-care guides" : "পাখি পালনের গাইড",
    description: blog ? undefined : en ? "Cages, food, breeding and everyday care for budgerigars, cockatiels, lovebirds, finches, doves and parakeets." : "বাজরিগার, ককাটেল, লাভবার্ড, ফিঞ্চ, ঘুঘু ও টিয়ার খাঁচা, খাবার, ব্রিডিং আর প্রতিদিনের যত্ন নিয়ে বাংলায় গাইড।",
    hidden: Boolean(loaderData.query || loaderData.topic || loaderData.page > 1),
  });
}

export default function Articles({ loaderData }: Route.ComponentProps) {
  const { t, to, pick } = useLocale();
  const { kind, query, topic, page, topics, articles, total } = loaderData;
  const base = to(kind === "blog" ? "/blog" : "/guides");
  const href = (next: { topic?: string; page?: number }) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    const chosen = next.topic ?? topic;
    if (chosen) params.set("topic", chosen);
    if (next.page && next.page > 1) params.set("page", String(next.page));
    return `${base}${params.size ? `?${params}` : ""}`;
  };
  const chip = (active: boolean) => cx("inline-flex min-h-11 items-center rounded-full border px-4 font-semibold whitespace-nowrap", active ? "border-leaf-800 bg-leaf-800 text-white" : "border-[#9db0a5] hover:bg-leaf-50");
  return (
    <div className="wrap pt-8 lg:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div><h1 className="display text-3xl sm:text-4xl">{kind === "blog" ? t.guides.blogTitle : t.guides.title}</h1><p className="mt-2 max-w-xl text-lg text-ink-soft">{kind === "blog" ? t.guides.blogText : t.guides.text}</p></div>
        <Form action={base} role="search" className="flex w-full max-w-sm gap-2">
          <label htmlFor="article-search" className="sr-only">{t.guides.searchHint}</label>
          <input id="article-search" name="q" type="search" defaultValue={query} maxLength={80} placeholder={t.guides.searchHint} className={inputClass} />
          <Button>{t.nav.search}</Button>
        </Form>
      </div>
      {topics.length > 0 && (
        <nav className="swipe -mx-4 mt-6 flex gap-2.5 px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label={t.guides.all}>
          <Link to={href({ topic: "" })} className={chip(!topic)}>{t.guides.all}</Link>
          {topics.map((item) => <Link key={item.slug} to={href({ topic: item.slug })} className={chip(topic === item.slug)} aria-current={topic === item.slug ? "true" : undefined}>{pick(item.name_bn, item.name_en)}</Link>)}
        </nav>
      )}
      {articles.length ? (
        <>
          <ul className="mt-8 grid gap-x-12 lg:grid-cols-2">
            {articles.map((article) => (
              <li key={article.id} className="border-t-2 border-leaf-800 py-6">
                <Link to={to(`${kind === "blog" ? "/blog" : "/guides"}/${article.slug}`)} prefetch="intent" className="group flex gap-5">
                  {article.image && <Picture image={article.image} alt="" sizes="8rem" className="size-28 shrink-0 rounded-control object-cover" />}
                  <span>
                    <span className="text-[0.95rem] text-ink-soft">{pick(article.topic_bn, article.topic_en)}</span>
                    <span className="mt-0.5 block text-xl leading-snug font-semibold group-hover:text-leaf-700 sm:text-2xl sm:leading-snug">{pick(article.title_bn, article.title_en)}</span>
                    <span className="mt-2 block text-ink-soft">{truncate(pick(article.excerpt_bn, article.excerpt_en), 180)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <PageLinks page={page} pageSize={PAGE_SIZE} total={total} href={(next) => href({ page: next })} labels={{ page: t.common.page, prev: t.common.prev, next: t.common.next }} />
        </>
      ) : <EmptyShelf title={query ? t.search.none : t.guides.empty} text={query ? t.search.noneText : t.guides.emptyText} to={query || topic ? base : to("/videos")} label={query || topic ? t.guides.all : t.nav.videos} />}
    </div>
  );
}

