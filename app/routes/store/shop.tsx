import { SlidersHorizontal } from "lucide-react";
import { data, Form, Link } from "react-router";
import { BirdFace, isBird } from "~/components/art/birds";
import { EmptyShelf } from "~/components/store/empty";
import { ProductGrid } from "~/components/store/product-card";
import { Button, buttonClass, Check, cx, PageLinks, SelectField } from "~/components/ui";
import { cleanLine } from "~/core/text";
import { useLocale } from "~/i18n";
import { breadcrumbs, layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { listCategories, listProducts, listSpecies, PRODUCT_SORTS, type ProductSort } from "~/server/services/catalog.server";
import type { Route } from "./+types/shop";

const PAGE_SIZE = 24;

export async function loader({ context, params, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const field = (name: string) => cleanLine(url.searchParams.get(name) ?? "").slice(0, 80);
  const sort = PRODUCT_SORTS.find((item) => item === field("sort")) ?? "relevance";
  const filters = { query: field("q"), bird: field("bird"), sort, inStock: field("stock") === "1", onSale: field("sale") === "1", page: Math.min(500, Math.max(1, Number(field("page")) || 1)) };
  const [categories, species] = await Promise.all([listCategories(app.db), listSpecies(app.db)]);
  const category = params.category ? categories.find((item) => item.slug === params.category) : undefined;
  if (params.category && !category) throw data(null, { status: 404 });
  const { products, total } = await listProducts(app, { query: filters.query, category: category?.slug, species: filters.bird, sort, inStock: filters.inStock, onSale: filters.onSale, page: filters.page, pageSize: PAGE_SIZE });
  return { categories, species, category: category ?? null, filters, products, total };
}

export function meta({ matches, loaderData }: Route.MetaArgs) {
  const layout = layoutData(matches);
  if (!layout || !loaderData) return [];
  const { category, filters } = loaderData;
  const name = (item: { name_bn: string; name_en: string }) => (layout.lang === "en" && item.name_en ? item.name_en : item.name_bn);
  const shop = layout.lang === "en" ? "Shop" : "দোকান";
  const path = category ? `/shop/${category.slug}` : "/shop";
  return pageSeo({
    layout, path, title: category ? name(category) : shop, description: category ? category.description_bn : undefined, image: category?.image,
    // Filtered and later pages are for people, not for search engines.
    hidden: Boolean(filters.query || filters.bird || filters.inStock || filters.onSale || filters.page > 1 || filters.sort !== "relevance"),
    jsonLd: [breadcrumbs(layout, category ? [[shop, "/shop"], [name(category), path]] : [[shop, "/shop"]])],
  });
}

type Filters = Route.ComponentProps["loaderData"]["filters"];

function address(base: string, filters: Filters, change: Partial<Filters>): string {
  const next = { ...filters, page: 1, ...change };
  const query = new URLSearchParams();
  if (next.query) query.set("q", next.query);
  if (next.bird) query.set("bird", next.bird);
  if (next.sort !== "relevance") query.set("sort", next.sort);
  if (next.inStock) query.set("stock", "1");
  if (next.onSale) query.set("sale", "1");
  if (next.page > 1) query.set("page", String(next.page));
  const text = query.toString();
  return text ? `${base}?${text}` : base;
}

export default function Shop({ loaderData }: Route.ComponentProps) {
  const { t, to, pick } = useLocale();
  const { categories, species, category, filters, products, total } = loaderData;
  const base = to(category ? `/shop/${category.slug}` : "/shop");
  const filtered = Boolean(filters.query || filters.bird || filters.inStock || filters.onSale);
  const count = [filters.inStock, filters.onSale, filters.sort !== "relevance"].filter(Boolean).length;
  const title = filters.query ? t.shop.resultsFor(filters.query) : category ? pick(category.name_bn, category.name_en) : t.shop.title;
  const chip = (active: boolean) => cx("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 font-semibold whitespace-nowrap", active ? "border-leaf-800 bg-leaf-800 text-white" : "border-[#9db0a5] bg-white hover:bg-leaf-50");

  return (
    <div className="wrap grid gap-x-10 pt-6 lg:grid-cols-[15rem_1fr] lg:pt-10">
      <nav className="hidden lg:block" aria-label={t.shop.category}>
        <h2 className="mb-2 font-semibold text-ink-soft">{t.shop.category}</h2>
        <ul>
          {[{ slug: "", name_bn: t.shop.all, name_en: t.shop.all, products: -1 }, ...categories].map((item) => {
            const active = (category?.slug ?? "") === item.slug;
            return (
              <li key={item.slug}>
                <Link to={to(item.slug ? `/shop/${item.slug}` : "/shop")} aria-current={active ? "page" : undefined} className={cx("block rounded-control px-3 py-2 leading-snug", active ? "bg-leaf-100 font-semibold text-leaf-900" : "hover:bg-leaf-50", item.products === 0 && "text-ink-faint")}>{pick(item.name_bn, item.name_en)}</Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="min-w-0">
        <h1 className="display text-3xl sm:text-4xl">{title}</h1>
        {category?.description_bn && <p className="mt-2 max-w-2xl text-ink-soft">{pick(category.description_bn, category.description_en)}</p>}

        {!category && species.length > 0 && (
          <nav className="swipe -mx-4 mt-5 flex gap-2.5 px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label={t.shop.bird}>
            <Link to={address(base, filters, { bird: "" })} className={chip(!filters.bird)} aria-current={!filters.bird ? "true" : undefined}>{t.shop.anyBird}</Link>
            {species.map((bird) => (
              <Link key={bird.slug} to={address(base, filters, { bird: bird.slug })} className={cx(chip(filters.bird === bird.slug), "pl-2")} aria-current={filters.bird === bird.slug ? "true" : undefined}>
                {isBird(bird.art) && <BirdFace kind={bird.art} className="-my-1 h-9 w-8" />}{pick(bird.name_bn, bird.name_en)}
              </Link>
            ))}
          </nav>
        )}

        <div className="swipe -mx-4 mt-3 flex gap-2.5 px-4 lg:hidden">
          <details className="relative w-full">
            <summary className="flex min-h-11 items-center justify-between rounded-control border border-[#9db0a5] px-4 font-semibold">{category ? pick(category.name_bn, category.name_en) : t.nav.allCategories}<span aria-hidden="true">▾</span></summary>
            <ul className="mt-1 rounded-control border border-line bg-white p-2">
              {[{ slug: "", name_bn: t.shop.all, name_en: t.shop.all }, ...categories].map((item) => <li key={item.slug}><Link to={to(item.slug ? `/shop/${item.slug}` : "/shop")} className="block rounded-control px-3 py-2.5 hover:bg-leaf-50">{pick(item.name_bn, item.name_en)}</Link></li>)}
            </ul>
          </details>
        </div>

        <div className="mt-5 flex items-center justify-between gap-4 border-b border-line pb-3">
          <h2 className="text-ink-soft"><span role="status">{t.shop.results(total)}</span></h2>
          <details className="group relative">
            <summary className={buttonClass("quiet", "sm", "bg-leaf-50")}><SlidersHorizontal size={18} aria-hidden />{t.shop.filters}{count > 0 && <span className="grid size-5 place-content-center rounded-full bg-leaf-800 text-xs text-white">{count}</span>}</summary>
            <Form action={base} className="absolute top-full right-0 z-20 mt-2 w-72 space-y-3 rounded-tile border border-line bg-white p-5 shadow-[0_18px_40px_-18px_rgb(12_42_31/.45)]">
              {filters.query && <input type="hidden" name="q" value={filters.query} />}
              {filters.bird && <input type="hidden" name="bird" value={filters.bird} />}
              <SelectField label={t.shop.sort} name="sort" defaultValue={filters.sort}>{PRODUCT_SORTS_UI.map((sort) => <option key={sort} value={sort}>{t.shop.sorts[sort]}</option>)}</SelectField>
              <Check label={t.shop.inStock} name="stock" value="1" defaultChecked={filters.inStock} />
              <Check label={t.shop.onSale} name="sale" value="1" defaultChecked={filters.onSale} />
              <Button className="w-full">{t.shop.apply}</Button>
            </Form>
          </details>
        </div>

        {products.length ? (
          <>
            <ProductGrid products={products} layout="beside" className="mt-6" />
            <PageLinks page={filters.page} pageSize={PAGE_SIZE} total={total} href={(page) => address(base, filters, { page })} labels={{ page: t.common.page, prev: t.common.prev, next: t.common.next }} />
          </>
        ) : filtered ? (
          <EmptyShelf title={t.shop.emptyTitle} text={t.shop.emptyText} to={base} label={t.shop.clear} />
        ) : (
          <EmptyShelf title={t.shop.emptyShopTitle} text={t.shop.emptyShopText} to={to(category ? "/shop" : "/videos")} label={category ? t.shop.all : t.nav.videos} />
        )}
      </div>
    </div>
  );
}

/** Repeated here because server modules never reach the browser. */
const PRODUCT_SORTS_UI: readonly ProductSort[] = ["relevance", "new", "price_low", "price_high"];
