import { Check, CircleX, Star, Undo2 } from "lucide-react";
import { data, Form, Link, redirect, useNavigation } from "react-router";
import { NestPot } from "~/components/art/birds";
import { CopyButton } from "~/components/store/copy";
import { PayTo } from "~/components/store/pay-to";
import { Button, ButtonLink, cx, Notice, TextArea, TextField } from "~/components/ui";
import { cleanText } from "~/core/text";
import { districtName } from "~/core/districts";
import { type OrderStatus, PAYMENT_LABEL } from "~/core/order-status";
import { formatPhone } from "~/core/phone";
import { useLocale } from "~/i18n";
import { layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { getOwnOrder, normalizeOrderNo, normalizeReference, type OrderDetail, submitPayment } from "~/server/services/orders.server";
import { withinLimit } from "~/server/services/rate-limit.server";
import { reviewedProductIds, submitReview } from "~/server/services/reviews.server";
import { getSettings } from "~/server/services/settings.server";
import type { Route } from "./+types/order";

async function ownOrder({ context, request, params }: Pick<Route.LoaderArgs, "context" | "request" | "params">) {
  const app = getApp(context);
  const orderNo = normalizeOrderNo(params.orderNo);
  const detail = orderNo ? await getOwnOrder(app, request, orderNo) : null;
  // A stranger and a wrong number get the same answer: please show that this order is yours.
  if (!detail) throw redirect(`${params.lang ? "/en" : ""}/track${orderNo ? `?order=${orderNo}` : ""}`);
  return { app, detail };
}

/** Chosen field by field, so a new internal column can never slip out to the customer by itself. */
const forCustomer = ({ order_no, status, payment_status, created_at, customer_name, customer_phone, district, area, address, subtotal, discount, delivery_fee, total, courier_name, tracking_code, payment_method }: OrderDetail["order"]) => ({
  order_no, status, payment_status, created_at, customer_name, customer_phone, district, area, address, subtotal, discount, delivery_fee, total, courier_name, tracking_code, payment_method,
});

export async function loader(args: Route.LoaderArgs) {
  const { app, detail } = await ownOrder(args);
  const { order, items, events, payments, method, paid, due } = detail;
  const [settings, reviewed] = await Promise.all([getSettings(app.db), reviewedProductIds(app, order.id)]);
  return {
    order: forCustomer(order), items: items.map(({ id, product_name, variant_label, qty, unit_price, line_total, slug }) => ({ id, product_name, variant_label, qty, unit_price, line_total, slug })), method, paid, due, isNew: args.url.searchParams.get("new") === "1",
    // Internal notes and staff names never leave the server.
    events: events.filter((event) => event.is_public).map(({ actor_name: _, ...event }) => event),
    payments: payments.map(({ id, amount, status, reference }) => ({ id, amount, status, reference })),
    // Notes on accepted payments are for the shop only. The reason for a refusal is meant for the customer.
    refusal: payments.findLast((payment) => payment.status === "rejected")?.review_note ?? "",
    reviewable: settings.reviews.enabled && order.status === "delivered" ? [...new Map(items.filter((item) => item.product_id !== null && !reviewed.includes(item.product_id)).map((item) => [item.product_id, item])).values()] : [],
  };
}

export async function action(args: Route.ActionArgs) {
  const { app, detail } = await ownOrder(args);
  const form = await args.request.formData();
  if (!(await withinLimit(app, { name: "order-form", key: String(detail.order.id), max: 15, windowSeconds: 3600 }))) return data({ kind: "payment" as const, error: "too_many" as const }, { status: 429 });
  if (form.get("intent") === "review") {
    const rating = Number(form.get("rating"));
    const ok = Number.isInteger(rating) && rating >= 1 && rating <= 5 && (await submitReview(app, { orderId: detail.order.id, productId: Number(form.get("product")), rating, body: cleanText(String(form.get("body") ?? "")).slice(0, 1000) })) === "ok";
    return { kind: "review" as const, ok };
  }
  const reference = String(form.get("reference") ?? "");
  if (normalizeReference(reference).length < 6) return data({ kind: "payment" as const, error: "reference" as const }, { status: 400 });
  const result = await submitPayment(app, { orderId: detail.order.id, sender: String(form.get("sender") ?? ""), reference });
  return result.ok ? { kind: "payment" as const, error: null } : data({ kind: "payment" as const, error: result.reason }, { status: 400 });
}

export const meta = ({ matches, params }: Route.MetaArgs) => pageSeo({ layout: layoutData(matches), path: `/order/${params.orderNo}`, title: params.orderNo, hidden: true });

const PATH: OrderStatus[] = ["new", "confirmed", "processing", "shipped", "delivered"];

function Steps({ status, events }: { status: OrderStatus; events: Route.ComponentProps["loaderData"]["events"] }) {
  const { t, dateTime } = useLocale();
  const stopped = status === "cancelled" || status === "returned";
  const reached = status === "pending" ? 0 : PATH.indexOf(status);
  const when = (step: OrderStatus) => events.find((event) => event.type === "status" && event.to_status === step)?.created_at;
  const steps = stopped ? [...PATH.filter((step) => when(step)), status] : PATH;
  return (
    <ol>
      {steps.map((step, index) => {
        const done = stopped || index <= reached;
        const last = index === steps.length - 1;
        const bad = stopped && last;
        const time = when(step);
        return (
          <li key={step} className="relative flex gap-4 pb-6 last:pb-0" aria-current={!stopped && index === reached ? "step" : undefined}>
            {!last && <span className={cx("absolute top-8 bottom-0 left-[0.95rem] w-0.5", stopped || index < reached ? "bg-leaf-600" : "bg-line")} aria-hidden="true" />}
            <span className={cx("grid size-8 shrink-0 place-content-center rounded-full", bad ? "bg-danger text-white" : done ? "bg-leaf-700 text-white" : "border-2 border-line bg-white")} aria-hidden="true">{bad ? step === "returned" ? <Undo2 size={17} /> : <CircleX size={18} /> : done ? <Check size={18} /> : null}</span>
            <span><span className={cx("block text-lg leading-8", done ? "font-semibold" : "text-ink-faint")}>{t.order.step[step]}</span>{time && <span className="block text-[0.95rem] text-ink-soft">{dateTime(time)}</span>}</span>
          </li>
        );
      })}
    </ol>
  );
}

function ReviewForm({ item, sending }: { item: Route.ComponentProps["loaderData"]["reviewable"][number]; sending: boolean }) {
  const { t } = useLocale();
  return (
    <Form method="post" className="border-t border-line py-5" preventScrollReset>
      <input type="hidden" name="intent" value="review" /><input type="hidden" name="product" value={item.product_id ?? ""} />
      <p className="text-lg font-semibold">{item.product_name}</p>
      <fieldset className="mt-2"><legend className="text-ink-soft">{t.reviews.rating}</legend>
        <div className="flex flex-row-reverse justify-end">
          {[5, 4, 3, 2, 1].map((star) => (
            <label key={star} className="peer cursor-pointer p-1 text-[#9db0a5] peer-has-checked:text-millet-600 has-checked:text-millet-600 hover:text-millet-500 peer-hover:text-millet-500">
              <input type="radio" name="rating" value={star} required className="sr-only" /><Star size={30} fill="currentColor" aria-hidden /><span className="sr-only">{t.reviews.starName(star)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <TextArea label={t.reviews.body} name="body" id={`review-${item.product_id}`} note={t.common.optional} rows={2} maxLength={1000} className="mt-2" />
      <Button variant="outline" size="sm" className="mt-3" disabled={sending}>{t.reviews.send}</Button>
    </Form>
  );
}

export default function OrderPage({ loaderData, actionData }: Route.ComponentProps) {
  const { t, to, taka, num, lang, dateTime } = useLocale();
  const { order, items, events, payments, method, paid, due, isNew, reviewable, refusal } = loaderData;
  const sending = useNavigation().state !== "idle";
  const o = t.order;
  const waiting = payments.find((payment) => payment.status === "submitted");
  const closed = order.status === "cancelled" || order.status === "returned";
  const canPay = method?.kind === "manual" && due > 0 && !waiting && !closed;
  const payError = actionData?.kind === "payment" ? actionData.error : null;

  return (
    <div className="wrap max-w-5xl pt-6 lg:pt-10">
      {isNew ? (
        <div className="flex items-center gap-5 rounded-panel bg-leaf-900 p-6 text-white sm:p-8">
          <NestPot tone="marigold" bird="lovebird" className="w-24 shrink-0 sm:w-32" />
          <div><h1 className="display text-2xl sm:text-4xl">{o.thanks}</h1><p className="mt-1 text-leaf-100">{o.thanksText}</p></div>
        </div>
      ) : <h1 className="display text-3xl">{o.message[order.status]}</h1>}

      <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-line pb-6">
        <p><span className="block text-ink-soft">{o.number}</span><strong className="text-2xl font-semibold tracking-wide">{order.order_no}</strong></p>
        <CopyButton value={order.order_no} label={o.saveNumber} done={o.copied} />
        <p className="sm:ml-auto sm:text-right"><span className="block text-ink-soft">{o.placed}</span>{dateTime(order.created_at)}</p>
      </div>

      <div className="mt-8 grid gap-x-14 gap-y-10 lg:grid-cols-[1fr_1.35fr]">
        <section>
          <h2 className="mb-4 text-xl font-semibold">{o.steps}</h2>
          {order.status === "pending" && <Notice tone="warn" className="mb-5">{o.message.pending}</Notice>}
          <Steps status={order.status} events={events} />
          {(order.courier_name || order.tracking_code) && (
            <dl className="mt-6 rounded-tile bg-leaf-50 p-4">
              {order.courier_name && <div className="flex gap-3"><dt className="text-ink-soft">{o.courier}</dt><dd className="font-semibold">{order.courier_name}</dd></div>}
              {order.tracking_code && <div className="mt-1.5 flex flex-wrap items-center gap-3"><dt className="text-ink-soft">{o.tracking}</dt><dd className="font-semibold">{order.tracking_code}</dd><CopyButton value={order.tracking_code} label={o.saveNumber} done={o.copied} /></div>}
            </dl>
          )}
        </section>

        <div className="space-y-10">
          {(canPay || waiting || payError) && method && (
            <section>
              <h2 className="mb-3 text-xl font-semibold">{waiting ? o.payment : o.payNow}</h2>
              {waiting && <Notice tone="info">{o.payWaiting}{waiting.reference && <p className="mt-1">{t.checkout.manual.reference}: <strong className="font-semibold">{waiting.reference}</strong></p>}</Notice>}
              {canPay && (
                <Form method="post" className="space-y-4" preventScrollReset>
                  {order.payment_status === "rejected" && <Notice tone="bad" role="alert">{o.payRejected}{refusal && <p className="mt-1">{o.shopNote} {refusal}</p>}</Notice>}
                  <PayTo method={method} amount={due} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField label={t.checkout.manual.reference} name="reference" required autoComplete="off" autoCapitalize="characters" error={payError ? o.payErrors[payError] : undefined} />
                    <TextField label={t.checkout.manual.sender} name="sender" type="tel" inputMode="tel" note={t.common.optional} />
                  </div>
                  <Button disabled={sending}>{o.paySend}</Button>
                </Form>
              )}
            </section>
          )}

          <section>
            <h2 className="mb-3 text-xl font-semibold">{o.items}</h2>
            <ul className="border-t border-line">
              {items.map((item) => (
                <li key={item.id} className="flex justify-between gap-4 border-b border-line py-3 leading-snug">
                  <span>{item.slug ? <Link to={to(`/product/${item.slug}`)} className="font-semibold hover:text-leaf-700">{item.product_name}</Link> : <span className="font-semibold">{item.product_name}</span>}<span className="block text-ink-soft">{[item.variant_label, `${num(item.qty)} × ${taka(item.unit_price)}`].filter(Boolean).join(", ")}</span></span>
                  <span className="shrink-0 font-semibold">{taka(item.line_total)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1.5">
              <div className="flex justify-between"><dt>{t.checkout.subtotal}</dt><dd>{taka(order.subtotal)}</dd></div>
              {order.discount > 0 && <div className="flex justify-between"><dt>{o.discount}</dt><dd>{taka(-order.discount)}</dd></div>}
              <div className="flex justify-between"><dt>{t.checkout.delivery}</dt><dd>{order.delivery_fee ? taka(order.delivery_fee) : t.checkout.free}</dd></div>
              <div className="flex justify-between border-t border-line pt-2 text-xl font-semibold"><dt>{t.checkout.total}</dt><dd>{taka(order.total)}</dd></div>
              {paid > 0 && <div className="flex justify-between text-leaf-700"><dt>{o.paid}</dt><dd>{taka(paid)}</dd></div>}
              {due > 0 && !closed && <div className="flex justify-between font-semibold"><dt>{method?.kind === "cod" ? o.dueCod : o.due}</dt><dd>{taka(due)}</dd></div>}
            </dl>
          </section>

          <section className="grid gap-8 sm:grid-cols-2">
            <div><h2 className="mb-1.5 text-xl font-semibold">{o.deliverTo}</h2><p>{order.customer_name}</p><p>{formatPhone(order.customer_phone, lang)}</p><p className="text-ink-soft">{[order.address, order.area, districtName(order.district, lang)].filter(Boolean).join(", ")}</p></div>
            <div><h2 className="mb-1.5 text-xl font-semibold">{o.payment}</h2><p>{lang === "en" && method?.name_en ? method.name_en : (method?.name_bn ?? order.payment_method)}</p><p className="text-ink-soft">{PAYMENT_LABEL[lang][order.payment_status]}</p></div>
          </section>

          {(reviewable.length > 0 || actionData?.kind === "review") && (
            <section>
              <h2 className="mb-3 text-xl font-semibold">{t.reviews.write}</h2>
              {actionData?.kind === "review" && <Notice tone={actionData.ok ? "good" : "bad"} role="status" className="mb-4">{actionData.ok ? t.reviews.thanks : t.reviews.failed}</Notice>}
              {reviewable.map((item) => <ReviewForm key={item.id} item={item} sending={sending} />)}
            </section>
          )}
          <p className="flex flex-wrap items-center gap-4 border-t border-line pt-6">{o.help}<ButtonLink to={to("/contact")} variant="outline" size="sm">{t.nav.contact}</ButtonLink></p>
        </div>
      </div>
    </div>
  );
}
