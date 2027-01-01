import { Minus, Plus, Trash2 } from "lucide-react";
import { useEffect } from "react";
import { data, Link, redirect, useFetcher } from "react-router";
import { EmptyShelf } from "~/components/store/empty";
import { ProductPicture } from "~/components/store/picture";
import type { AddResult } from "~/components/store/product-card";
import { announceCart } from "~/components/store/cart-count";
import { buttonClass, ButtonLink, cx, Notice } from "~/components/ui";
import { cartCount, MAX_CART_LINES, MAX_LINE_QTY, upsertLine } from "~/core/cart";
import { useLocale } from "~/i18n";
import { layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { cartCookie, readCart } from "~/server/http.server";
import { findVariantPrice, quoteCart, type QuoteLine, settledCart } from "~/server/services/cart.server";
import { getSettings, listZones } from "~/server/services/settings.server";
import type { Route } from "./+types/cart";

export async function loader({ context, request }: Route.LoaderArgs) {
  const app = getApp(context);
  const cart = readCart(request);
  const [settings, zones] = await Promise.all([getSettings(app.db), listZones(app.db)]);
  const quote = await quoteCart(app.db, cart, settings.checkout.maxQtyPerItem);
  const freeOver = zones.map((zone) => zone.freeOver).filter((value): value is number => value !== null);
  // The notes about changed prices appear once. After that the cart remembers what the customer has seen.
  const kept = [...settledCart(quote), ...quote.lines.filter((line) => line.qty === 0).map((line) => ({ variantId: line.variantId, qty: line.wantedQty, seenPrice: line.unitPrice }))];
  return data({ quote, freeOver: zones.length && freeOver.length === zones.length ? Math.max(...freeOver) : null, minOrder: settings.checkout.minOrder }, { headers: { "Set-Cookie": cartCookie(request, kept) } });
}

export async function action({ context, request, params }: Route.ActionArgs) {
  const app = getApp(context);
  const form = await request.formData();
  const intent = form.get("intent");
  const variantId = Number(form.get("variant"));
  const qty = Math.trunc(Number(form.get("qty") ?? 1));
  const cart = readCart(request);
  const fromScript = new URL(request.url).pathname.endsWith(".data");
  const reply = (result: AddResult, cookie?: string) => {
    const headers = cookie ? { "Set-Cookie": cookie } : undefined;
    return fromScript ? data(result, { headers }) : redirect(params.lang ? "/en/cart" : "/cart", { headers });
  };
  if (!Number.isInteger(variantId) || variantId <= 0 || !Number.isInteger(qty) || qty < 0) return reply({ ok: false, count: cartCount(cart), problem: "gone" });

  const current = cart.find((line) => line.variantId === variantId);
  if (intent === "remove") {
    const next = upsertLine(cart, { variantId, qty: 0, seenPrice: 0 });
    return reply({ ok: true, count: cartCount(next) }, cartCookie(request, next));
  }
  const [variant, settings] = await Promise.all([findVariantPrice(app.db, variantId), getSettings(app.db)]);
  if (!variant) return reply({ ok: false, count: cartCount(cart), problem: "gone" });
  if (variant.stock === 0) return reply({ ok: false, count: cartCount(cart), problem: "soldOut" });
  const top = Math.min(variant.stock, settings.checkout.maxQtyPerItem, MAX_LINE_QTY);
  const wanted = intent === "set" ? qty : (current?.qty ?? 0) + Math.max(1, qty);
  if ((intent === "add" && (current?.qty ?? 0) >= top) || (!current && cart.length >= MAX_CART_LINES)) return reply({ ok: false, count: cartCount(cart), problem: "limit" });
  const next = current
    ? cart.map((line) => (line.variantId === variantId ? { ...line, qty: Math.min(wanted, top) } : line)).filter((line) => line.qty > 0)
    : [...cart, { variantId, qty: Math.min(wanted, top), seenPrice: variant.price }];
  return reply({ ok: true, count: cartCount(next) }, cartCookie(request, next));
}

export const meta = ({ matches }: Route.MetaArgs) => {
  const layout = layoutData(matches);
  return pageSeo({ layout, path: "/cart", title: layout?.lang === "en" ? "Your cart" : "আপনার কার্ট", hidden: true });
};

function Line({ line }: { line: QuoteLine }) {
  const { t, to, pick, taka, num } = useLocale();
  const fetcher = useFetcher();
  const pending = fetcher.formData;
  const removing = pending?.get("intent") === "remove";
  const qty = pending?.get("intent") === "set" ? Number(pending.get("qty")) : line.qty;
  const name = pick(line.nameBn, line.nameEn);
  const label = pick(line.labelBn, line.labelEn);
  const dead = line.qty === 0;
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data) announceCart();
  }, [fetcher.state, fetcher.data]);
  const step = "grid size-11 place-content-center text-leaf-800 hover:bg-leaf-50 disabled:text-line";
  const issue = line.issue && (line.issue === "reduced" ? t.cart.issues.reduced(line.qty) : line.issue === "price_changed" ? t.cart.issues.price_changed(line.seenPrice) : t.cart.issues[line.issue]);

  return (
    <li className={cx("flex gap-4 border-b border-line py-5 transition-opacity", (removing || fetcher.state !== "idle") && "opacity-55")}>
      <Link to={to(`/product/${line.slug}`)} className="block size-22 shrink-0 overflow-hidden rounded-control bg-leaf-50 sm:size-26" tabIndex={-1} aria-hidden="true"><ProductPicture image={line.image} art={line.art} alt="" sizes="6.5rem" className={dead ? "opacity-50" : ""} /></Link>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg leading-snug font-semibold"><Link to={to(`/product/${line.slug}`)} className="hover:text-leaf-700">{name}</Link></h2>
        <p className="text-ink-soft">{label && `${label}, `}{taka(line.unitPrice)} {t.cart.each}</p>
        {issue && <p className={cx("mt-1 leading-snug font-semibold", dead ? "text-danger" : "text-millet-600")}>{issue}</p>}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
          {dead ? <span /> : (
            <div className="flex items-center overflow-hidden rounded-control border border-[#9db0a5]" role="group" aria-label={`${t.product.qty}: ${name}`}>
              {([[-1, Minus, t.product.less], [1, Plus, t.product.more]] as const).map(([change, Icon, text], index) => (
                <fetcher.Form key={change} method="post" className={index ? "order-3" : ""}>
                  <input type="hidden" name="intent" value="set" /><input type="hidden" name="variant" value={line.variantId} /><input type="hidden" name="qty" value={qty + change} />
                  <button className={step} disabled={change < 0 ? qty <= 1 : qty >= line.available} aria-label={text}><Icon size={18} aria-hidden /></button>
                </fetcher.Form>
              ))}
              <output className="order-2 w-9 text-center text-lg font-semibold">{num(qty)}</output>
            </div>
          )}
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="remove" /><input type="hidden" name="variant" value={line.variantId} />
            <button className={buttonClass("quiet", "sm", "text-ink-soft")} aria-label={`${t.cart.remove}: ${name}`}><Trash2 size={17} aria-hidden />{t.cart.remove}</button>
          </fetcher.Form>
        </div>
      </div>
      <p className="hidden text-lg font-semibold sm:block">{taka(line.unitPrice * (dead ? 0 : qty))}</p>
    </li>
  );
}

export default function Cart({ loaderData }: Route.ComponentProps) {
  const { t, to, taka } = useLocale();
  const { quote, freeOver, minOrder } = loaderData;
  useEffect(() => {
    announceCart();
  }, [quote]);
  if (!quote.lines.length) return <div className="wrap"><h1 className="sr-only">{t.cart.title}</h1><EmptyShelf title={t.cart.empty} text={t.cart.emptyText} to={to("/shop")} label={t.common.goShop} /></div>;
  const tooSmall = quote.subtotal < minOrder;
  const blocked = quote.count === 0 || tooSmall;
  return (
    <div className="wrap pt-6 pb-28 lg:pt-10 lg:pb-0">
      <h1 className="display text-3xl sm:text-4xl">{t.cart.title}</h1>
      <div className="mt-4 grid gap-x-14 gap-y-8 lg:grid-cols-[1.7fr_1fr]">
        <ul className="border-t border-line">{quote.lines.map((line) => <Line key={line.variantId} line={line} />)}</ul>
        <section className="h-fit rounded-panel bg-husk-100 p-6 lg:sticky lg:top-24" aria-label={t.checkout.summary}>
          <dl className="space-y-2.5 text-lg">
            <div className="flex justify-between gap-4"><dt>{t.cart.subtotal}</dt><dd className="font-semibold">{taka(quote.subtotal)}</dd></div>
            <div className="flex justify-between gap-4"><dt>{t.cart.delivery}</dt><dd className="text-right text-base text-ink-soft">{t.cart.deliveryLater}</dd></div>
          </dl>
          {freeOver !== null && <p className="mt-3 text-[0.98rem]">{t.cart.freeFrom(freeOver)}</p>}
          {tooSmall && quote.count > 0 && <Notice tone="warn" className="mt-4">{t.checkout.minOrder(minOrder)}</Notice>}
          <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:mt-5 lg:border-0 lg:bg-transparent lg:p-0">
            {blocked ? <span className={buttonClass("accent", "lg", "w-full opacity-50")} aria-disabled="true">{t.cart.checkout}</span> : <ButtonLink to={to("/checkout")} variant="accent" size="lg" className="w-full">{t.cart.checkout}</ButtonLink>}
          </div>
          <Link to={to("/shop")} className="mt-3 block text-center font-semibold text-leaf-700 underline underline-offset-4">{t.cart.keepShopping}</Link>
        </section>
      </div>
    </div>
  );
}
