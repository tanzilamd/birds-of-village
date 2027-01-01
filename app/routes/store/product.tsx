import { Minus, Plus, Star } from "lucide-react";
import { useState } from "react";
import { data, Link } from "react-router";
import { BirdFace, isBird } from "~/components/art/birds";
import { Markdown } from "~/components/store/markdown";
import { Picture, ProductPicture } from "~/components/store/picture";
import { Price, ProductGrid, useAddToCart } from "~/components/store/product-card";
import { VideoTile } from "~/components/store/video";
import { Button, cx, Notice } from "~/components/ui";
import { mediaUrl } from "~/core/media";
import { markdownText } from "~/core/markdown";
import { useLocale } from "~/i18n";
import { breadcrumbs, layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { getProduct, relatedProducts } from "~/server/services/catalog.server";
import { readSession } from "~/server/services/auth.server";
import { articlesForProduct, videosForProduct } from "~/server/services/content.server";
import { reviewsForProduct } from "~/server/services/reviews.server";
import { getSettings } from "~/server/services/settings.server";
import type { Route } from "./+types/product";

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const app = getApp(context);
  const session = await readSession(app, request);
  const detail = await getProduct(app, params.slug, { includeHidden: session !== null });
  if (!detail) throw data(null, { status: 404 });
  const { product } = detail;
  const [related, videos, articles, reviews, settings] = await Promise.all([
    relatedProducts(app, product), videosForProduct(app, product.id), articlesForProduct(app, product.id), reviewsForProduct(app, product.id), getSettings(app.db),
  ]);
  return { ...detail, related, videos, articles, reviews, maxQty: settings.checkout.maxQtyPerItem, reviewsOn: settings.reviews.enabled, isDraft: product.status !== "published", canEdit: session !== null };
}

export function meta({ matches, loaderData, params }: Route.MetaArgs) {
  const layout = layoutData(matches);
  if (!layout || !loaderData) return [];
  const { product, variants, images, category, reviews, isDraft } = loaderData;
  const pick = (bn: string, en: string) => (layout.lang === "en" && en ? en : bn);
  const name = pick(product.name_bn, product.name_en);
  const path = `/product/${params.slug}`;
  const url = `${layout.origin}${layout.lang === "en" ? "/en" : ""}${path}`;
  const description = product.seo_description || pick(product.summary_bn, product.summary_en) || markdownText(pick(product.description_bn, product.description_en));
  return pageSeo({
    layout, path, title: product.seo_title || name, description, image: images[0], type: "product", hidden: isDraft,
    jsonLd: [
      {
        "@type": "Product", name, description, sku: variants[0]?.sku, image: images.map((image) => `${layout.origin}${mediaUrl(image, 1200)}`),
        ...(category ? { category: pick(category.name_bn, category.name_en) } : {}),
        offers: variants.map((variant) => ({ "@type": "Offer", url, sku: variant.sku, name: pick(variant.label_bn, variant.label_en) || name, price: variant.sale_price ?? variant.price, priceCurrency: "BDT", availability: `https://schema.org/${variant.stock_qty > 0 ? "InStock" : "OutOfStock"}` })),
        ...(reviews.summary.count ? { aggregateRating: { "@type": "AggregateRating", ratingValue: reviews.summary.average.toFixed(1), reviewCount: reviews.summary.count } } : {}),
      },
      breadcrumbs(layout, [[layout.lang === "en" ? "Shop" : "দোকান", "/shop"], ...(category ? [[pick(category.name_bn, category.name_en), `/shop/${category.slug}`] as [string, string]] : []), [name, path]]),
    ],
  });
}

function Gallery({ images, art, name }: { images: Route.ComponentProps["loaderData"]["images"]; art: string; name: string }) {
  const { t } = useLocale();
  const [index, setIndex] = useState(0);
  const image = images[index] ?? images[0] ?? null;
  return (
    <div className="lg:sticky lg:top-24 lg:self-start">
      <div className="relative -mx-4 aspect-square overflow-hidden bg-leaf-50 sm:mx-0 sm:rounded-panel">
        <ProductPicture image={image} art={art} alt={name} sizes="(min-width: 64rem) 34rem, 100vw" priority />
        {!image && <p className="absolute inset-x-0 bottom-3 text-center text-ink-soft">{t.product.noPhoto}</p>}
      </div>
      {images.length > 1 && (
        <ul className="swipe mt-3 flex gap-2.5">
          {images.map((item, position) => (
            <li key={item.id}>
              <button type="button" onClick={() => setIndex(position)} aria-label={t.product.image(position + 1, images.length)} aria-pressed={position === index} className={cx("block size-18 overflow-hidden rounded-control border-2", position === index ? "border-leaf-800" : "border-transparent")}>
                <Picture image={item} alt="" sizes="5rem" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Buy({ variants, maxQty }: { variants: Route.ComponentProps["loaderData"]["variants"]; maxQty: number }) {
  const { t, pick, num, taka } = useLocale();
  const { fetcher, action, busy } = useAddToCart();
  const [chosen, setChosen] = useState(() => (variants.find((variant) => variant.stock_qty > 0) ?? variants[0])?.id);
  const [qty, setQty] = useState(1);
  const variant = variants.find((item) => item.id === chosen) ?? variants[0];
  if (!variant) return null;
  const top = Math.max(1, Math.min(variant.stock_qty, maxQty));
  const amount = Math.min(qty, top);
  const soldOut = variant.stock_qty === 0;
  const step = "grid size-12 place-content-center text-leaf-800 hover:bg-leaf-50 disabled:text-line";

  return (
    <fetcher.Form method="post" action={action}>
      <input type="hidden" name="intent" value="add" />
      <p className="mt-4 text-3xl" aria-live="polite"><Price variant={variant} />{variant.sale_price !== null && <span className="ml-3 align-middle rounded-full bg-[#fbe5dc] px-3 py-1 text-base font-semibold text-pot-coral">{t.product.save(variant.price - variant.sale_price)}</span>}</p>

      {variants.length > 1 || variant.label_bn ? (
        <fieldset className="mt-5">
          <legend className="mb-2 font-semibold">{t.product.size}</legend>
          <div className="flex flex-wrap gap-2.5">
            {variants.map((item) => (
              <label key={item.id} className="relative cursor-pointer">
                <input type="radio" name="variant" value={item.id} defaultChecked={item.id === chosen} onChange={() => { setChosen(item.id); setQty(1); }} className="peer sr-only" />
                <span className={cx("block min-w-24 rounded-control border-2 border-[#9db0a5] px-4 py-2 text-center peer-checked:border-leaf-800 peer-checked:bg-leaf-50 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-millet-500", item.stock_qty === 0 && "text-ink-faint")}>
                  <span className="block font-semibold">{pick(item.label_bn, item.label_en) || t.product.standard}</span>
                  <span className="block text-[0.95rem]">{item.stock_qty === 0 ? t.product.soldOut : taka(item.sale_price ?? item.price)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : <input type="hidden" name="variant" value={variant.id} />}

      <p className={cx("mt-5 font-semibold", soldOut ? "text-danger" : variant.stock_qty <= 5 ? "text-millet-600" : "text-leaf-700")} role="status">
        {soldOut ? t.product.soldOut : variant.stock_qty <= 5 ? t.product.onlyLeft(variant.stock_qty) : t.product.inStock}
      </p>

      {/* On phones this bar stays under the thumb while reading. */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-3 border-t border-line bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:mt-5 lg:border-0 lg:p-0">
        <div className="flex shrink-0 items-center overflow-hidden rounded-control border border-[#9db0a5]" role="group" aria-label={t.product.qty}>
          <button type="button" className={step} onClick={() => setQty(Math.max(1, amount - 1))} disabled={amount <= 1} aria-label={t.product.less}><Minus size={19} aria-hidden /></button>
          <input type="hidden" name="qty" value={amount} />
          <output className="w-8 text-center text-lg font-semibold">{num(amount)}</output>
          <button type="button" className={step} onClick={() => setQty(Math.min(top, amount + 1))} disabled={soldOut || amount >= top} aria-label={t.product.more}><Plus size={19} aria-hidden /></button>
        </div>
        <Button variant="accent" size="lg" className="flex-1" disabled={soldOut || busy}>{soldOut ? t.product.soldOut : busy ? t.product.adding : t.product.add}</Button>
      </div>
      {amount >= top && !soldOut && top === maxQty && <p className="mt-2 text-ink-soft">{t.product.limit(maxQty)}</p>}
      <p className="mt-4 text-[0.95rem] text-ink-faint">{t.product.sku}: {variant.sku}</p>
    </fetcher.Form>
  );
}

const Detail = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="border-t border-line py-6"><h2 className="mb-3 text-xl font-semibold">{title}</h2>{children}</section>
);

export default function ProductPage({ loaderData }: Route.ComponentProps) {
  const { t, to, pick, date, rating } = useLocale();
  const { product, category, variants, images, species, related, videos, articles, reviews, maxQty, reviewsOn, isDraft, canEdit } = loaderData;
  const name = pick(product.name_bn, product.name_en);
  const text = { description: pick(product.description_bn, product.description_en), ingredients: pick(product.ingredients_bn, product.ingredients_en), usage: pick(product.usage_bn, product.usage_en) };
  return (
    <div className="wrap pt-0 pb-20 sm:pt-6 lg:pb-0">
      {isDraft && <Notice tone="warn" className="my-4">{t.common.preview}</Notice>}
      <div className="grid gap-x-14 lg:grid-cols-[1.05fr_1fr]">
        <Gallery images={images} art={category?.art ?? "seed"} name={name} />
        <div className="pt-5 lg:pt-0">
          {category && <Link to={to(`/shop/${category.slug}`)} className="text-ink-soft underline underline-offset-4 hover:text-leaf-700">{pick(category.name_bn, category.name_en)}</Link>}
          <h1 className="mt-1 text-[1.75rem] leading-snug font-semibold sm:text-4xl sm:leading-snug">{name}</h1>
          {reviewsOn && reviews.summary.count > 0 && (
            <a href="#reviews" className="mt-1 inline-flex items-center gap-1.5 text-ink-soft"><Star size={18} fill="currentColor" className="text-millet-600" aria-hidden /><span className="font-semibold text-ink">{rating(reviews.summary.average)}</span>{t.reviews.summary(reviews.summary.count)}</a>
          )}
          {product.summary_bn && <p className="mt-2 text-lg text-ink-soft">{pick(product.summary_bn, product.summary_en)}</p>}
          <Buy variants={variants} maxQty={maxQty} />
          {canEdit && <Link to={`/admin/products/${product.id}`} className="mt-4 inline-block font-semibold text-leaf-700 underline underline-offset-4">{t.common.edit}</Link>}

          <div className="mt-8">
            {species.length > 0 && (
              <Detail title={t.product.suits}>
                <ul className="flex flex-wrap gap-x-5 gap-y-2">{species.map((bird) => <li key={bird.slug} className="flex items-center gap-2 font-semibold">{isBird(bird.art) && <BirdFace kind={bird.art} className="h-11 w-9" />}<Link to={to(`/shop?bird=${bird.slug}`)} className="hover:text-leaf-700">{pick(bird.name_bn, bird.name_en)}</Link></li>)}</ul>
              </Detail>
            )}
            {text.description && <Detail title={t.product.details}><Markdown source={text.description} className="prose-bov !text-[1.05rem]" /></Detail>}
            {text.ingredients && <Detail title={t.product.ingredients}><Markdown source={text.ingredients} className="prose-bov !text-[1.05rem]" /></Detail>}
            {text.usage && <Detail title={t.product.usage}><Markdown source={text.usage} className="prose-bov !text-[1.05rem]" /></Detail>}
            {articles.length > 0 && <Detail title={t.product.guides}><ul className="space-y-2.5">{articles.map((article) => <li key={article.id}><Link to={to(`/guides/${article.slug}`)} className="font-semibold text-leaf-700 underline underline-offset-4">{pick(article.title_bn, article.title_en)}</Link></li>)}</ul></Detail>}
          </div>
        </div>
      </div>

      {videos.length > 0 && <section className="mt-12"><h2 className="display mb-5 text-2xl">{t.product.videos}</h2><ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{videos.map((video) => <li key={video.id}><VideoTile video={video} /></li>)}</ul></section>}

      {reviewsOn && reviews.reviews.length > 0 && (
        <section id="reviews" className="mt-12 max-w-3xl">
          <h2 className="display mb-4 text-2xl">{t.reviews.title}</h2>
          <ul className="divide-y divide-line border-t border-line">
            {reviews.reviews.map((review) => (
              <li key={review.id} className="py-5">
                <p className="flex gap-0.5 text-millet-600" role="img" aria-label={t.reviews.stars(review.rating)}>{Array.from({ length: 5 }, (_, i) => <Star key={i} size={17} fill={i < review.rating ? "currentColor" : "none"} aria-hidden />)}</p>
                {review.body && <p className="mt-1.5 text-lg">{review.body}</p>}
                <p className="mt-1.5 text-[0.95rem] text-ink-soft"><span className="font-semibold text-ink">{review.customer_name}</span> ({t.reviews.verified}), {date(review.created_at)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {related.length > 0 && <section className="mt-14"><h2 className="display mb-5 text-2xl">{t.product.related}</h2><ProductGrid products={related} /></section>}
    </div>
  );
}
