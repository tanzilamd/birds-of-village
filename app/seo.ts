import type { MetaDescriptor } from "react-router";
import type { MediaRef } from "~/core/media";
import { mediaUrl } from "~/core/media";
import type { Lang } from "~/core/lang";
import { localPath, pick } from "~/core/lang";
import { truncate } from "~/core/text";
import type { SiteData } from "~/server/services/settings.server";

export interface LayoutData {
  lang: Lang;
  origin: string;
  site: SiteData;
  /** The address starts with something that is not a language of this shop, so there is no such page. */
  missing?: boolean;
}

interface PageSeo {
  /** The store layout's loader data. Missing only when the page itself failed to load. */
  layout: LayoutData | undefined;
  /** Path without a language prefix, for example "/shop". */
  path: string;
  title?: string;
  description?: string;
  image?: MediaRef | null;
  /** Full address of a picture hosted elsewhere, such as a video thumbnail. */
  imageUrl?: string;
  type?: "website" | "article" | "product";
  /** Structured data. Only facts that are visible on the page belong here. */
  jsonLd?: Array<Record<string, unknown> | null>;
  /** For filtered lists, carts and private pages. */
  hidden?: boolean;
}

export function pageSeo({ layout, path, title, description, image, imageUrl, type = "website", jsonLd = [], hidden = false }: PageSeo): MetaDescriptor[] {
  if (!layout) return [{ title: "Birds of Village" }];
  if (layout.missing) return []; // The "no such page" screen has its own title.
  const { lang, origin, site } = layout;
  const { seo, store, language } = site.settings;
  const siteTitle = pick(lang, seo.titleBn, seo.titleEn);
  const fullTitle = title ? `${title} | ${store.name}` : siteTitle;
  const summary = truncate(description || pick(lang, seo.descriptionBn, seo.descriptionEn), 160);
  const address = `${origin}${localPath(lang, path)}`;
  const picture = image ?? site.shareImage;
  const pictureUrl = picture ? `${origin}${mediaUrl(picture, 1200)}` : (imageUrl ?? `${origin}/share.png`);
  const tags: MetaDescriptor[] = [
    { title: fullTitle },
    { name: "description", content: summary },
    { property: "og:title", content: title ?? siteTitle },
    { property: "og:description", content: summary },
    { property: "og:type", content: type },
    { property: "og:url", content: address },
    { property: "og:image", content: pictureUrl },
    { property: "og:site_name", content: store.name },
    { property: "og:locale", content: lang === "bn" ? "bn_BD" : "en_US" },
    { name: "twitter:card", content: "summary_large_image" },
  ];
  if (hidden) tags.push({ name: "robots", content: "noindex, follow" });
  else {
    tags.push({ tagName: "link", rel: "canonical", href: address });
    if (language.englishEnabled) {
      tags.push(
        { tagName: "link", rel: "alternate", hrefLang: "bn", href: `${origin}${path}` },
        { tagName: "link", rel: "alternate", hrefLang: "en", href: `${origin}${localPath("en", path)}` },
        { tagName: "link", rel: "alternate", hrefLang: "x-default", href: `${origin}${path}` },
      );
    }
    for (const data of jsonLd) if (data) tags.push({ "script:ld+json": { "@context": "https://schema.org", ...data } });
  }
  return tags;
}

/** Finds the store layout's data in a page's `matches`. */
export const layoutData = (matches: ReadonlyArray<{ id: string; loaderData?: unknown } | undefined>): LayoutData | undefined =>
  matches.find((match) => match?.id === "routes/store/layout")?.loaderData as LayoutData | undefined;

export const breadcrumbs = (layout: LayoutData | undefined, items: Array<[name: string, path: string]>): Record<string, unknown> | null =>
  layout
    ? {
        "@type": "BreadcrumbList",
        itemListElement: items.map(([name, path], index) => ({ "@type": "ListItem", position: index + 1, name, item: `${layout.origin}${localPath(layout.lang, path)}` })),
      }
    : null;
