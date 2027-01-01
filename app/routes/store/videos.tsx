import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router";
import { EmptyShelf } from "~/components/store/empty";
import { VideoTile } from "~/components/store/video";
import { buttonClass, cx, PageLinks } from "~/components/ui";
import { cleanLine } from "~/core/text";
import { pageNumber } from "~/core/validation";
import { useLocale } from "~/i18n";
import { layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { listTopics, listVideos } from "~/server/services/content.server";
import type { Route } from "./+types/videos";

const PAGE_SIZE = 12;

export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const topic = cleanLine(url.searchParams.get("topic") ?? "").slice(0, 80);
  const page = pageNumber(url);
  const [topics, { videos, total }] = await Promise.all([listTopics(app.db), listVideos(app, { topic, page, pageSize: PAGE_SIZE, featuredFirst: !topic })]);
  return { topic, page, topics: topics.filter((item) => item.videos > 0), videos, total };
}

export function meta({ matches, loaderData }: Route.MetaArgs) {
  const layout = layoutData(matches);
  const en = layout?.lang === "en";
  return pageSeo({ layout, path: "/videos", title: en ? "Bird-keeping videos" : "পাখি পালনের ভিডিও", description: en ? "Videos from the Birds of Village YouTube channel, arranged by bird and topic." : "Birds of Village ইউটিউব চ্যানেলের ভিডিও, পাখি ও বিষয় অনুযায়ী সাজানো।", hidden: Boolean(loaderData?.topic || (loaderData?.page ?? 1) > 1) });
}

export default function Videos({ loaderData, matches }: Route.ComponentProps) {
  const { t, to, pick } = useLocale();
  const { topic, page, topics, videos, total } = loaderData;
  const channel = layoutData(matches)?.site.settings.social.youtube;
  const base = to("/videos");
  const href = (next: { topic?: string; page?: number }) => {
    const params = new URLSearchParams();
    const chosen = next.topic ?? topic;
    if (chosen) params.set("topic", chosen);
    if (next.page && next.page > 1) params.set("page", String(next.page));
    return `${base}${params.size ? `?${params}` : ""}`;
  };
  const chip = (active: boolean) => cx("inline-flex min-h-11 items-center rounded-full border px-4 font-semibold whitespace-nowrap", active ? "border-leaf-800 bg-leaf-800 text-white" : "border-[#9db0a5] hover:bg-leaf-50");
  return (
    <div className="wrap pt-8 lg:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="display text-3xl sm:text-4xl">{t.videos.title}</h1><p className="mt-2 text-lg text-ink-soft">{t.videos.text}</p></div>
        {channel && <a href={channel} target="_blank" rel="noopener noreferrer" className={buttonClass("outline")}>{t.home.channel}<ArrowUpRight size={18} aria-hidden /></a>}
      </div>
      {topics.length > 1 && (
        <nav className="swipe -mx-4 mt-6 flex gap-2.5 px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label={t.guides.all}>
          <Link to={href({ topic: "" })} className={chip(!topic)}>{t.videos.all}</Link>
          {topics.map((item) => <Link key={item.slug} to={href({ topic: item.slug })} className={chip(topic === item.slug)} aria-current={topic === item.slug ? "true" : undefined}>{pick(item.name_bn, item.name_en)}</Link>)}
        </nav>
      )}
      {videos.length ? (
        <>
          <ul className="mt-8 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{videos.map((video) => <li key={video.id}><VideoTile video={video} /></li>)}</ul>
          <PageLinks page={page} pageSize={PAGE_SIZE} total={total} href={(next) => href({ page: next })} labels={{ page: t.common.page, prev: t.common.prev, next: t.common.next }} />
        </>
      ) : <EmptyShelf title={t.videos.empty} text={t.videos.text} to={base} label={t.videos.all} />}
    </div>
  );
}
