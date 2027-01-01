export const LANGS = ["bn", "en"] as const;
export type Lang = (typeof LANGS)[number];

export const isLang = (value: unknown): value is Lang => value === "bn" || value === "en";

/** Picks the text for the current language and falls back to Bengali when English is empty. */
export function pick(lang: Lang, bn: string | null | undefined, en: string | null | undefined): string {
  return lang === "en" && en?.trim() ? en : (bn ?? "");
}

/** Bengali lives at the root of the site, English under /en. */
export function localPath(lang: Lang, path: string): string {
  if (!path.startsWith("/")) return path;
  if (lang === "bn") return path;
  return path === "/" ? "/en" : `/en${path}`;
}

export function stripLang(pathname: string): string {
  if (pathname === "/en") return "/";
  return pathname.startsWith("/en/") ? pathname.slice(3) : pathname;
}
