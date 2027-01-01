import { ArrowUpRight, ChevronDown, Star } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import { isBird, NestPot, POT_ORDER } from "~/components/art/birds";
import { ThingArt } from "~/components/art/things";
import { Blocks } from "~/components/store/markdown";
import { Picture } from "~/components/store/picture";
import { ProductGrid } from "~/components/store/product-card";
import { VideoPlayer, VideoRow } from "~/components/store/video";
import { ButtonLink, buttonClass, cx } from "~/components/ui";
import { parseMarkdown } from "~/core/markdown";
import { useLocale } from "~/i18n";
import { layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import * as catalog from "~/server/services/catalog.server";
import * as content from "~/server/services/content.server";
import { latestReviews } from "~/server/services/reviews.server";
import type { Route } from "./+types/home";

/** Sections with nothing real to show are left out, so the page never displays an empty or invented block. */
const MIN_BEST_SELLERS = 3;
const POOL = 24;

export async function loader({ context }: Route.LoaderArgs) {
  const app = getApp(context);
  const sections = await content.listHomeSections(app.db);
  const limit = (type: content.HomeSectionType) => sections.find((section) => section.type === type)?.item_limit ?? 0;
  const when = <T,>(type: content.HomeSectionType, work: (count: number) => Promise<T[]>): Promise<T[]> => (limit(type) ? work(limit(type)) : Promise.resolve([]));
  const [species, categories, banners, featured, best, fresh, offers, videos, guides, reviews, faqs] = await Promise.all([
    catalog.listSpecies(app.db), catalog.listCategories(app.db), when("banners", () => content.listBanners(app)),
    when("featured", () => catalog.featuredProducts(app, POOL)), when("best_sellers", () => catalog.bestSellers(app, POOL)), when("new_arrivals", () => catalog.newProducts(app, POOL)), when("offers", () => catalog.offerProducts(app, POOL)),
    when("videos", async (count) => (await content.listVideos(app, { pageSize: count, featuredFirst: true })).videos), when("guides", async (count) => (await content.listArticles(app, { kind: "guide", pageSize: count })).articles),
    when("reviews", (count) => latestReviews(app, count)), when("faq", async (count) => (await content.listFaqs(app.db, { home: true })).slice(0, count)),
  ]);
  // Each product appears once on the page, in the first section that wants it.
  const pools: Partial<Record<content.HomeSectionType, catalog.ProductCard[]>> = { featured, offers, new_arrivals: fresh, best_sellers: best.length >= MIN_BEST_SELLERS ? best : [] };
  const shown = new Set<number>();
  const products: Partial<Record<content.HomeSectionType, catalog.ProductCard[]>> = {};
  for (const { type, item_limit } of sections) {
    const picks = (pools[type] ?? []).filter((product) => !shown.has(product.id)).slice(0, item_limit);
    if (picks.length < 2 && shown.size > 0) continue;
    for (const product of picks) shown.add(product.id);
    products[type] = picks;
  }
  return { sections, products, species: species.slice(0, 6), categories: categories.slice(0, limit("categories")), banners, videos, guides, reviews, faqs };
}

export function meta({ matches, loaderData }: Route.MetaArgs) {
  const layout = layoutData(matches);
  const social = layout?.site.settings.social;
  return pageSeo({
    layout, path: "/",
    jsonLd: layout ? [
      { "@type": "Organization", name: layout.site.settings.store.name, url: layout.origin, logo: `${layout.origin}/icon-512.png`, sameAs: [social?.youtube, social?.facebook, social?.instagram, social?.tiktok].filter(Boolean) },
      { "@type": "WebSite", name: layout.site.settings.store.name, url: layout.origin, potentialAction: { "@type": "SearchAction", target: `${layout.origin}/search?q={query}`, "query-input": "required name=query" } },
      loaderData?.faqs.length ? { "@type": "FAQPage", mainEntity: loaderData.faqs.map((faq) => ({ "@type": "Question", name: layout.lang === "en" && faq.question_en ? faq.question_en : faq.question_bn, acceptedAnswer: { "@type": "Answer", text: layout.lang === "en" && faq.answer_en ? faq.answer_en : faq.answer_bn } })) } : null,
    ] : [],
  });
}

type Data = Route.ComponentProps["loaderData"];
type Section = Data["sections"][number];

function Heading({ section, more }: { section: Section; more?: { to: string; label?: string } }) {
  const { pick, t } = useLocale();
  const text = pick(section.text_bn, section.text_en);
  return (
    <div className="mb-6 flex items-end justify-between gap-4 self-start">
      <div>
        <h2 className="display text-[1.7rem] sm:text-3xl">{pick(section.title_bn, section.title_en)}</h2>
        {text && <p className="mt-1 max-w-xl text-ink-soft">{text}</p>}
      </div>
      {more && <Link to={more.to} className="shrink-0 pb-1 font-semibold text-leaf-700 underline underline-offset-4 hover:text-leaf-900">{more.label ?? t.common.seeAll}</Link>}
    </div>
  );
}

const Band = ({ children, className }: { children: ReactNode; className?: string }) => <section className={cx("wrap py-9 sm:py-12", className)}>{children}</section>;

/** The shelf of nest pots is the shop's real first question: which bird is this for? */
function Hero({ section, data }: { section: Section; data: Data }) {
  const { t, to, pick } = useLocale();
  const rows = [data.species.slice(0, 3), data.species.slice(3, 6)].filter((row) => row.length);
  return (
    <section className="overflow-hidden bg-leaf-900 text-white">
      <div className="wrap grid items-center gap-8 pt-9 pb-10 lg:grid-cols-[1fr_1.12fr] lg:gap-12 lg:pt-14 lg:pb-16">
        <div>
          <h1 className="display text-[2.35rem] leading-[1.3] sm:text-5xl sm:leading-[1.28] lg:text-[3.4rem]">{pick(section.title_bn, section.title_en)}</h1>
          <p className="mt-4 max-w-md text-lg text-leaf-100 sm:text-xl sm:leading-relaxed">{pick(section.text_bn, section.text_en)}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink to={to("/shop")} variant="accent" size="lg">{t.common.goShop}</ButtonLink>
            <Link to={to("/guides")} className={buttonClass("onDark", "lg")}>{t.common.goGuides}</Link>
          </div>
        </div>
        {rows.length > 0 && (
          <nav aria-label={t.home.pickBird} className="-mx-1">
            <p className="mb-3 text-lg font-semibold">{t.home.pickBird}</p>
            {rows.map((row, shelf) => (
              <ul key={shelf} className="mb-5 grid grid-cols-3 last:mb-0">
                {row.map((bird, index) => (
                  <li key={bird.slug}>
                    <Link to={to(`/shop?bird=${bird.slug}`)} className="pot-link block text-center">
                      <span className="block px-1.5 sm:px-5"><NestPot tone={POT_ORDER[(shelf * 3 + index) % POT_ORDER.length]!} bird={isBird(bird.art) ? bird.art : "budgie"} className="-mb-[5%] w-full" /></span>
                      <span className={cx("bamboo relative block", index > 0 && "rounded-l-none", index < row.length - 1 && "rounded-r-none")} />
                      <span className="block px-1 pt-2 text-[1.02rem] leading-tight font-semibold sm:text-lg">{pick(bird.name_bn, bird.name_en)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </nav>
        )}
      </div>
    </section>
  );
}

const TONES = { millet: "bg-millet-100", leaf: "bg-leaf-100", coral: "bg-[#fbe5dc]", sky: "bg-[#e0eff8]" } as const;

function Banners({ banners }: { banners: Data["banners"] }) {
  const { pick, to } = useLocale();
  return (
    <Band className="pb-0 sm:pb-0">
      <ul className={cx("grid gap-4", banners.length > 1 && "lg:grid-cols-2")}>
        {banners.map((banner) => {
          const button = pick(banner.button_bn, banner.button_en);
          return (
            <li key={banner.id} className={cx("flex overflow-hidden rounded-panel", TONES[banner.tone])}>
              <div className="flex flex-1 flex-col items-start justify-center gap-2 p-6 sm:p-8">
                <h2 className="display text-2xl sm:text-[1.7rem]">{pick(banner.title_bn, banner.title_en)}</h2>
                {banner.text_bn && <p>{pick(banner.text_bn, banner.text_en)}</p>}
                {banner.href && button && <a href={banner.href.startsWith("/") ? to(banner.href) : banner.href} className={buttonClass("primary", "md", "mt-2")}>{button}</a>}
              </div>
              {banner.image && <div className="w-2/5 shrink-0"><Picture image={banner.image} alt="" sizes="(min-width: 64rem) 16rem, 40vw" className="size-full object-cover" /></div>}
            </li>
          );
        })}
      </ul>
    </Band>
  );
}

function Categories({ section, data }: { section: Section; data: Data }) {
  const { pick, to } = useLocale();
  return (
    <div className="bg-husk-100">
      <Band>
        <Heading section={section} />
        <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
          {data.categories.map((category) => (
            <li key={category.slug} className="border-t border-husk-300">
              <Link to={to(`/shop/${category.slug}`)} prefetch="intent" className="group flex items-center gap-4 py-3">
                <span className="size-15 shrink-0 overflow-hidden rounded-control">{category.image ? <Picture image={category.image} alt="" sizes="4rem" className="size-full object-cover" /> : <ThingArt kind={category.art} className="size-full" />}</span>
                <span className="text-lg leading-snug font-semibold group-hover:text-leaf-700">{pick(category.name_bn, category.name_en)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Band>
    </div>
  );
}

function Videos({ section, data, channel }: { section: Section; data: Data; channel: string }) {
  const { t, to, pick } = useLocale();
  const [first, ...rest] = data.videos;
  if (!first) return null;
  return (
    <Band>
      <Heading section={section} more={{ to: to("/videos") }} />
      <div className="grid gap-8 lg:grid-cols-[1.45fr_1fr]">
        <div>
          <VideoPlayer youtubeId={first.youtube_id} title={pick(first.title_bn, first.title_en)} />
          <h3 className="mt-3 text-xl leading-snug font-semibold"><Link to={to(`/videos/${first.youtube_id}`)} className="hover:text-leaf-700">{pick(first.title_bn, first.title_en)}</Link></h3>
        </div>
        <div>
          <ul className="space-y-4">{rest.map((video) => <li key={video.id}><VideoRow video={video} /></li>)}</ul>
          {channel && <a href={channel} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "md", "mt-6")}>{t.home.channel}<ArrowUpRight size={18} aria-hidden /></a>}
        </div>
      </div>
    </Band>
  );
}

function WhyUs({ section }: { section: Section }) {
  const { pick } = useLocale();
  const blocks = parseMarkdown(pick(section.text_bn, section.text_en));
  const list = blocks[0]?.t === "ul" ? blocks[0] : null;
  return (
    <div className="bg-leaf-900 text-white">
      <Band>
        <h2 className="display mb-6 text-[1.7rem] sm:text-3xl">{pick(section.title_bn, section.title_en)}</h2>
        {list ? (
          <ul className="grid gap-8 text-lg leading-relaxed sm:grid-cols-3 [&_strong]:mb-1 [&_strong]:block [&_strong]:text-xl [&_strong]:font-semibold [&_strong]:text-millet-400">
            {list.items.map((item, index) => <li key={index} className="border-t-2 border-leaf-600 pt-4"><Blocks blocks={[{ t: "p", c: item }]} /></li>)}
          </ul>
        ) : <div className="prose-bov"><Blocks blocks={blocks} /></div>}
      </Band>
    </div>
  );
}

function Reviews({ section, data }: { section: Section; data: Data }) {
  const { t, to } = useLocale();
  return (
    <Band>
      <Heading section={section} />
      <ul className="grid gap-8 md:grid-cols-3">
        {data.reviews.map((review) => (
          <li key={review.id}>
            <p className="mb-2 flex gap-0.5 text-millet-600" role="img" aria-label={t.reviews.stars(review.rating)}>{Array.from({ length: 5 }, (_, i) => <Star key={i} size={18} fill={i < review.rating ? "currentColor" : "none"} aria-hidden />)}</p>
            <blockquote className="text-lg leading-relaxed">{review.body}</blockquote>
            <p className="mt-2 text-ink-soft"><span className="font-semibold text-ink">{review.customer_name}</span>, <Link to={to(`/product/${review.product_slug}`)} className="underline underline-offset-4">{review.product_name}</Link></p>
          </li>
        ))}
      </ul>
    </Band>
  );
}

function Guides({ section, data }: { section: Section; data: Data }) {
  const { to, pick } = useLocale();
  return (
    <Band>
      <Heading section={section} more={{ to: to("/guides") }} />
      <ul className="grid gap-x-10 md:grid-cols-3">
        {data.guides.map((guide) => (
          <li key={guide.id} className="border-t-2 border-leaf-800 py-5">
            <p className="text-[0.95rem] text-ink-soft">{pick(guide.topic_bn, guide.topic_en)}</p>
            <h3 className="mt-1 text-xl leading-snug font-semibold"><Link to={to(`/guides/${guide.slug}`)} prefetch="intent" className="hover:text-leaf-700">{pick(guide.title_bn, guide.title_en)}</Link></h3>
            <p className="mt-2 line-clamp-3 text-ink-soft">{pick(guide.excerpt_bn, guide.excerpt_en)}</p>
          </li>
        ))}
      </ul>
    </Band>
  );
}

function Faq({ section, data }: { section: Section; data: Data }) {
  const { t, to, pick } = useLocale();
  return (
    <Band className="pb-0">
      <div className="grid gap-x-10 gap-y-4 lg:grid-cols-[1fr_2fr]">
        <div>
          <h2 className="display text-[1.7rem] sm:text-3xl">{pick(section.title_bn, section.title_en)}</h2>
          <Link to={to("/faq")} className="mt-2 inline-block font-semibold text-leaf-700 underline underline-offset-4 hover:text-leaf-900">{t.common.seeAll}</Link>
        </div>
        <div className="border-t border-line">
          {data.faqs.map((faq) => (
            <details key={faq.id} className="group border-b border-line">
              <summary className="flex items-center justify-between gap-4 py-4 text-lg font-semibold">{pick(faq.question_bn, faq.question_en)}<ChevronDown className="shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary>
              <p className="max-w-2xl pb-5 leading-relaxed text-ink-soft">{pick(faq.answer_bn, faq.answer_en)}</p>
            </details>
          ))}
        </div>
      </div>
    </Band>
  );
}

export default function Home({ loaderData: data, matches }: Route.ComponentProps) {
  const { t, to } = useLocale();
  const channel = layoutData(matches)?.site.settings.social.youtube ?? "";
  const products = (section: Section, more: string, tint = "") => {
    const list = data.products[section.type];
    if (!list?.length) return null;
    // Two products beside their heading fill the row. A half-empty grid would look unfinished.
    const few = list.length <= 2;
    return (
      <div className={tint}>
        <Band className={few ? "lg:grid lg:grid-cols-2 lg:gap-6" : ""}>
          <Heading section={section} more={{ to: more }} />
          <ProductGrid products={list} layout={few ? "pair" : "wide"} />
        </Band>
      </div>
    );
  };
  const noProducts = Object.values(data.products).every((list) => !list?.length);

  const render = (section: Section): ReactNode => {
    switch (section.type) {
      case "hero": return (
        <>
          <Hero section={section} data={data} />
          {noProducts && <div className="bg-husk-100"><div className="wrap py-8"><h2 className="display text-2xl">{t.home.emptyTitle}</h2><p className="mt-1 text-ink-soft">{t.home.emptyText}</p></div></div>}
        </>
      );
      case "banners": return data.banners.length ? <Banners banners={data.banners} /> : null;
      case "featured": return products(section, to("/shop"));
      case "best_sellers": return products(section, to("/shop"));
      case "new_arrivals": return products(section, to("/shop?sort=new"));
      case "offers": return products(section, to("/shop?sale=1"), "bg-[#fdf0e9]");
      case "categories": return data.categories.length ? <Categories section={section} data={data} /> : null;
      case "videos": return <Videos section={section} data={data} channel={channel} />;
      case "guides": return data.guides.length ? <Guides section={section} data={data} /> : null;
      case "why_us": return <WhyUs section={section} />;
      case "reviews": return data.reviews.length ? <Reviews section={section} data={data} /> : null;
      case "faq": return data.faqs.length ? <Faq section={section} data={data} /> : null;
    }
  };
  return data.sections.map((section) => <Fragment key={section.type}>{render(section)}</Fragment>);
}
