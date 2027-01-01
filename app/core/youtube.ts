const ID = /^[\w-]{11}$/;

/** Accepts a video ID or any common YouTube link and returns the 11-character ID. */
export function parseYouTubeId(input: string): string | null {
  const value = input.trim();
  if (ID.test(value)) return value;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const [, first, second] = url.pathname.split("/");
    id = first === "watch" ? url.searchParams.get("v") : ["embed", "shorts", "live", "v"].includes(first ?? "") ? (second ?? null) : null;
  }
  return id && ID.test(id) ? id : null;
}

export const youTubeThumb = (id: string, size: "mq" | "hq" = "hq"): string => `https://i.ytimg.com/vi/${id}/${size}default.jpg`;
export const youTubeWatchUrl = (id: string): string => `https://www.youtube.com/watch?v=${id}`;
export const youTubeEmbedUrl = (id: string): string => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
