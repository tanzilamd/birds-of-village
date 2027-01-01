import { ArrowUpRight } from "lucide-react";
import { data, Link } from "react-router";
import { ProductGrid } from "~/components/store/product-card";
import { VideoPlayer, VideoRow } from "~/components/store/video";
import { buttonClass } from "~/components/ui";
import { youTubeThumb, youTubeWatchUrl } from "~/core/youtube";
import { useLocale } from "~/i18n";
import { breadcrumbs, layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { getVideo } from "~/server/services/content.server";
import type { Route } from "./+types/video";

export async function loader({ context, params }: Route.LoaderArgs) {
  const detail = await getVideo(getApp(context), params.id);
  if (!detail) throw data(null, { status: 404 });
  return detail;
}

export function meta({ matches, loaderData, params }: Route.MetaArgs) {
  const layout = layoutData(matches);
  if (!layout || !loaderData) return [];
  const { video } = loaderData;
  const title = layout.lang === "en" && video.title_en ? video.title_en : video.title_bn;
  return pageSeo({ layout, path: `/videos/${params.id}`, title, description: video.description_bn || title, imageUrl: youTubeThumb(video.youtube_id), jsonLd: [breadcrumbs(layout, [[layout.lang === "en" ? "Videos" : "ভিডিও", "/videos"], [title, `/videos/${params.id}`]])] });
}

/** The address to put under a YouTube video: it shows the products used in that video. */
export default function VideoPage({ loaderData }: Route.ComponentProps) {
  const { t, to, pick } = useLocale();
  const { video, products, articles, more } = loaderData;
  const title = pick(video.title_bn, video.title_en);
  return (
    <div className="wrap pt-6 lg:pt-10">
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[1.7fr_1fr]">
        <div>
          <VideoPlayer youtubeId={video.youtube_id} title={title} className="-mx-4 !rounded-none sm:mx-0 sm:!rounded-panel" />
          <h1 className="mt-4 text-2xl leading-snug font-semibold sm:text-3xl sm:leading-snug">{title}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-4">
            {video.topic_slug && <Link to={to(`/videos?topic=${video.topic_slug}`)} className="text-ink-soft underline underline-offset-4 hover:text-leaf-700">{pick(video.topic_bn, video.topic_en)}</Link>}
            <a href={youTubeWatchUrl(video.youtube_id)} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "sm")}>{t.videos.onYouTube}<ArrowUpRight size={16} aria-hidden /></a>
          </p>
          {video.description_bn && <p className="mt-4 max-w-2xl whitespace-pre-line">{video.description_bn}</p>}
        </div>
        <aside>
          {articles.length > 0 && <section className="mb-9"><h2 className="mb-2.5 text-xl font-semibold">{t.videos.guides}</h2><ul className="space-y-2.5">{articles.map((article) => <li key={article.id}><Link to={to(`/guides/${article.slug}`)} className="font-semibold text-leaf-700 underline underline-offset-4">{pick(article.title_bn, article.title_en)}</Link></li>)}</ul></section>}
          {more.length > 0 && <section><h2 className="mb-4 text-xl font-semibold">{t.videos.more}</h2><ul className="space-y-4">{more.map((item) => <li key={item.id}><VideoRow video={item} /></li>)}</ul></section>}
        </aside>
      </div>
      {products.length > 0 && <section className="mt-14"><h2 className="display mb-5 text-2xl">{t.videos.products}</h2><ProductGrid products={products} /></section>}
    </div>
  );
}
