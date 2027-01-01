import { toSearchText } from "~/core/text";
import { youTubeWatchUrl } from "~/core/youtube";
import type { App } from "../context.server";
import { videoSearchText } from "./search.server";
import { bumpContent, getSettings } from "./settings.server";

/**
 * Two official, optional sources. The shop never needs either of them:
 *   1. oEmbed fills in a video's title when the owner pastes a link. No key needed.
 *   2. The YouTube Data API can fetch new uploads automatically once YOUTUBE_API_KEY is set.
 * Pages always read videos from our own database, so YouTube being slow or down changes nothing.
 */
export async function fetchVideoTitle(youtubeId: string): Promise<string | null> {
  try {
    const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(youTubeWatchUrl(youtubeId))}`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const data = (await response.json()) as { title?: unknown };
    return typeof data.title === "string" ? data.title.slice(0, 200) : null;
  } catch {
    return null;
  }
}

export type SyncResult = { ok: true; added: number; checked: number } | { ok: false; reason: "no_key" | "no_channel" | "request_failed" };

interface PlaylistResponse {
  items?: Array<{ snippet?: { title?: string; description?: string; resourceId?: { videoId?: string } }; contentDetails?: { videoPublishedAt?: string } }>;
}

/** One request a run, one quota unit out of 10,000 a day. Existing videos and the owner's edits are left alone. */
export async function syncYouTube(app: App): Promise<SyncResult> {
  const key = app.env.YOUTUBE_API_KEY;
  const { youtube } = await getSettings(app.db);
  if (!key) return { ok: false, reason: "no_key" };
  if (!/^UC[\w-]{22}$/.test(youtube.channelId)) return { ok: false, reason: "no_channel" };
  const remember = (value: string) => app.db.stmt("INSERT INTO meta (key, value) VALUES ('youtube_sync', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", value);

  let data: PlaylistResponse;
  try {
    // A channel's uploads playlist has the same ID with UU in place of UC.
    const query = new URLSearchParams({ part: "snippet,contentDetails", playlistId: `UU${youtube.channelId.slice(2)}`, maxResults: "25", key });
    const response = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?${query}`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = (await response.json()) as PlaylistResponse;
  } catch (error) {
    // The request address contains the key, so only the status is kept.
    const detail = error instanceof Error && /^HTTP \d+$/.test(error.message) ? error.message : "no connection";
    await remember(JSON.stringify({ at: app.now, ok: false, detail })).run();
    return { ok: false, reason: "request_failed" };
  }

  const videos = (data.items ?? []).flatMap((item) => {
    const id = item.snippet?.resourceId?.videoId;
    const publishedAt = Date.parse(item.contentDetails?.videoPublishedAt ?? "");
    return id && item.snippet?.title && Number.isFinite(publishedAt) ? [{ id, title: item.snippet.title.slice(0, 200), publishedAt }] : [];
  });
  const topics = await app.db.all<{ id: number; name_bn: string; name_en: string }>("SELECT id, name_bn, name_en FROM topics");
  const results = await app.db.batch([
    ...videos.map((video) =>
      app.db.stmt(
        "INSERT INTO videos (youtube_id, title_bn, search_text, topic_id, is_visible, source, published_at, created_at) VALUES (?, ?, ?, ?, ?, 'api', ?, ?) ON CONFLICT (youtube_id) DO NOTHING",
        video.id, video.title, videoSearchText({ title_bn: video.title, title_en: "", youtube_id: video.id }), guessTopic(video.title, topics), youtube.autoPublish, video.publishedAt, app.now,
      ),
    ),
    remember(JSON.stringify({ at: app.now, ok: true, checked: videos.length })),
  ]);
  const added = results.slice(0, videos.length).reduce((sum, result) => sum + result.meta.changes, 0);
  if (added && youtube.autoPublish) await bumpContent(app.db).run();
  return { ok: true, added, checked: videos.length };
}

/** Puts a new video under a topic when the topic's first word appears in the title. The owner can change it. */
export function guessTopic(title: string, topics: Array<{ id: number; name_bn: string; name_en: string }>): number | null {
  const text = toSearchText(title);
  for (const topic of topics) {
    const words = [topic.name_bn.split(/\s+/)[0], topic.name_en.split(/\s+/)[0]].map((word) => toSearchText(word)).filter((word) => word.length >= 4);
    if (words.some((word) => text.includes(word))) return topic.id;
  }
  return null;
}

export async function youTubeStatus(app: App): Promise<{ hasKey: boolean; last: { at: number; ok: boolean; detail?: string; checked?: number } | null }> {
  const row = await app.db.first<{ value: string }>("SELECT value FROM meta WHERE key = 'youtube_sync'");
  return { hasKey: Boolean(app.env.YOUTUBE_API_KEY), last: row ? JSON.parse(row.value) : null };
}
