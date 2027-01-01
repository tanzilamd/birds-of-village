import { Check, Plus } from "lucide-react";
import { useEffect } from "react";
import { Link, useFetcher } from "react-router";
import { Button, buttonClass, cx } from "~/components/ui";
import { useLocale } from "~/i18n";
import type { CardVariant, ProductCard as Product } from "~/server/services/catalog.server";
import { ProductPicture } from "./picture";
import { useToast } from "~/components/toast";
import { announceCart } from "./cart-count";

export interface AddResult {
  ok: boolean;
  count: number;
  problem?: "gone" | "soldOut" | "limit";
}

/** Sends one size to the cart. Without JavaScript the same form works and opens the cart page. */
export function useAddToCart() {
  const fetcher = useFetcher<AddResult>();
  const toast = useToast();
  const { t, to } = useLocale();
  const { data, state } = fetcher;
  useEffect(() => {
    if (state !== "idle" || !data) return;
    if (data.ok) {
      announceCart();
      toast({ message: t.product.added, action: { label: t.product.viewCart, to: to("/cart") } });
    } else toast({ message: t.product.errors[data.problem ?? "gone"], bad: true });
    // The result object is new after every press, so the same product can be added again.
  }, [data, state]);
  return { fetcher, action: to("/cart"), busy: state !== "idle" };
}

export function Price({ variant, className }: { variant: Pick<CardVariant, "price" | "sale_price">; className?: string }) {
  const { t, taka } = useLocale();
  if (variant.sale_price === null) return <span className={cx("font-semibold", className)}>{taka(variant.price)}</span>;
  return (
    <span className={className}>
      <span className="sr-only">{t.product.nowPrice} </span>
      <span className="font-semibold text-pot-coral">{taka(variant.sale_price)}</span>{" "}
      <span className="sr-only">{t.product.oldPrice} </span>
      <del className="text-[0.9em] text-ink-faint">{taka(variant.price)}</del>
    </span>
  );
}

const effective = (variant: CardVariant) => variant.sale_price ?? variant.price;

/** "৳৬০ থেকে" in Bengali, "From ৳60" in English. */
function PriceFrom({ amount }: { amount: number }) {
  const { lang, t, taka } = useLocale();
  const word = <span className="text-base font-normal text-ink-soft">{t.common.from}</span>;
  return <span className="font-semibold">{lang === "en" ? <>{word} {taka(amount)}</> : <>{taka(amount)} {word}</>}</span>;
}

export function ProductCard({ product }: { product: Product }) {
  const { t, pick, to } = useLocale();
  const { fetcher, action, busy } = useAddToCart();
  const { variants } = product;
  const available = variants.filter((variant) => variant.stock_qty > 0);
  const soldOut = available.length === 0;
  const cheapest = [...(soldOut ? variants : available)].sort((a, b) => effective(a) - effective(b))[0];
  if (!cheapest) return null;
  const single = variants.length === 1;
  const name = pick(product.name_bn, product.name_en);
  const saving = Math.max(0, ...available.map((variant) => (variant.sale_price === null ? 0 : variant.price - variant.sale_price)));
  const href = to(`/product/${product.slug}`);

  return (
    <article className="flex h-full flex-col">
      <Link to={href} prefetch="intent" className="group relative block overflow-hidden rounded-tile bg-leaf-50" tabIndex={-1} aria-hidden="true">
        <span className="block aspect-square transition-transform duration-300 group-hover:scale-[1.03]">
          <ProductPicture image={product.image} art={product.art} alt="" sizes="(min-width: 64rem) 18rem, (min-width: 40rem) 30vw, 46vw" className={soldOut ? "opacity-55" : ""} />
        </span>
        {(soldOut || saving > 0 || product.isNew) && (
          <span className={cx("absolute top-2 left-2 rounded-full px-2.5 py-0.5 text-sm font-semibold", soldOut ? "bg-ink text-white" : saving > 0 ? "bg-pot-coral text-white" : "bg-white text-leaf-800")}>
            {soldOut ? t.product.soldOut : saving > 0 ? t.product.save(saving) : t.product.isNew}
          </span>
        )}
      </Link>
      <h3 className="mt-2.5 text-[1.03rem] leading-snug font-semibold">
        <Link to={href} prefetch="intent" className="hover:text-leaf-700">{name}</Link>
      </h3>
      <p className="mt-0.5 text-[0.95rem] text-ink-soft">{single ? pick(cheapest.label_bn, cheapest.label_en) : variants.map((variant) => pick(variant.label_bn, variant.label_en)).filter(Boolean).join(", ")}</p>
      <p className="mt-1 mb-3 text-lg">
        {single || variants.every((variant) => effective(variant) === effective(cheapest)) ? <Price variant={cheapest} /> : <PriceFrom amount={effective(cheapest)} />}
      </p>
      <div className="mt-auto">
        {single && !soldOut ? (
          <fetcher.Form method="post" action={action}>
            <input type="hidden" name="intent" value="add" />
            <input type="hidden" name="variant" value={cheapest.id} />
            <Button variant="outline" size="sm" className="w-full" disabled={busy} aria-label={`${t.product.add}: ${name}`}>
              {fetcher.data?.ok && !busy ? <Check size={17} aria-hidden /> : <Plus size={17} aria-hidden />}
              {busy ? t.product.adding : t.product.add}
            </Button>
          </fetcher.Form>
        ) : (
          <Link to={href} className={buttonClass(soldOut ? "quiet" : "outline", "sm", "w-full")} aria-label={`${soldOut ? t.product.details : t.product.chooseSize}: ${name}`}>
            {soldOut ? t.product.details : t.product.chooseSize}
          </Link>
        )}
      </div>
    </article>
  );
}

const COLUMNS = {
  wide: "sm:grid-cols-3 lg:grid-cols-4",
  /** Next to the filters, where there is less room. */
  beside: "sm:grid-cols-3 xl:grid-cols-4",
  /** One or two products next to their heading. */
  pair: "",
};

export const ProductGrid = ({ products, layout = "wide", className }: { products: Product[]; layout?: keyof typeof COLUMNS; className?: string }) => (
  <ul className={cx("grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6", COLUMNS[layout], className)}>
    {products.map((product) => <li key={product.id}><ProductCard product={product} /></li>)}
  </ul>
);
