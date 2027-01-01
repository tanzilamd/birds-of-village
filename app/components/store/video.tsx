import { Play } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { cx } from "~/components/ui";
import { youTubeEmbedUrl, youTubeThumb } from "~/core/youtube";
import { useLocale } from "~/i18n";
import type { VideoCard as Video } from "~/server/services/content.server";

const PlayMark = ({ small = false }: { small?: boolean }) => (
  <span className={cx("absolute inset-0 m-auto grid place-content-center rounded-full bg-millet-500 text-ink", small ? "size-10" : "size-16")} aria-hidden="true">
    <Play size={small ? 18 : 28} fill="currentColor" className="translate-x-0.5" />
  </span>
);

/** Shows only a picture until someone presses play, so a video costs no data unless it is watched. */
export function VideoPlayer({ youtubeId, title, className }: { youtubeId: string; title: string; className?: string }) {
  const { t } = useLocale();
  const [playing, setPlaying] = useState(false);
  return (
    <div className={cx("relative aspect-video overflow-hidden rounded-tile bg-ink", className)}>
      {playing ? (
        <iframe src={youTubeEmbedUrl(youtubeId)} title={title} className="size-full" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <a href={`https://www.youtube.com/watch?v=${youtubeId}`} onClick={(event) => { event.preventDefault(); setPlaying(true); }} className="group block size-full" aria-label={t.videos.play(title)}>
          <img src={youTubeThumb(youtubeId)} alt="" loading="lazy" decoding="async" width={480} height={360} className="size-full object-cover transition-opacity group-hover:opacity-85" />
          <PlayMark />
        </a>
      )}
    </div>
  );
}

export function VideoRow({ video }: { video: Video }) {
  const { pick, to } = useLocale();
  return (
    <Link to={to(`/videos/${video.youtube_id}`)} className="group flex gap-4">
      <span className="relative block aspect-video w-36 shrink-0 overflow-hidden rounded-control bg-ink sm:w-44">
        <img src={youTubeThumb(video.youtube_id, "mq")} alt="" loading="lazy" decoding="async" width={320} height={180} className="size-full object-cover" />
        <PlayMark small />
      </span>
      <span className="line-clamp-3 self-center leading-snug font-semibold group-hover:text-leaf-700">{pick(video.title_bn, video.title_en)}</span>
    </Link>
  );
}

export function VideoTile({ video }: { video: Video }) {
  const { pick, to } = useLocale();
  return (
    <Link to={to(`/videos/${video.youtube_id}`)} className="group block">
      <span className="relative block aspect-video overflow-hidden rounded-tile bg-ink">
        <img src={youTubeThumb(video.youtube_id)} alt="" loading="lazy" decoding="async" width={480} height={360} className="size-full object-cover transition-opacity group-hover:opacity-85" />
        <PlayMark small />
      </span>
      <span className="mt-2.5 block leading-snug font-semibold group-hover:text-leaf-700">{pick(video.title_bn, video.title_en)}</span>
    </Link>
  );
}
