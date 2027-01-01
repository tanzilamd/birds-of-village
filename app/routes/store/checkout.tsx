import { useEffect, useRef, useState } from "react";
import { data, Form, Link, redirect, useNavigation } from "react-router";
import { PayTo } from "~/components/store/pay-to";
import { Button, ButtonLink, cx, Notice, SelectField, TextArea, TextField } from "~/components/ui";
import { checkoutSchema } from "~/core/checkout";
import { findZone, zoneFee } from "~/core/delivery";
import { DIVISIONS } from "~/core/districts";
import { formValues, parseForm } from "~/core/validation";
import { useLocale } from "~/i18n";
import { layoutData, pageSeo } from "~/seo";
import { getApp } from "~/server/context.server";
import { cartCookie, readCart } from "~/server/http.server";
import { quoteCart, settledCart } from "~/server/services/cart.server";
import { browserToken, type OrderProblem, placeOrder } from "~/server/services/orders.server";
import { withinLimit } from "~/server/services/rate-limit.server";
import { getSettings, listPaymentMethods, listZones } from "~/server/services/settings.server";
import type { Route } from "./+types/checkout";

export async function loader({ context, request, params }: Route.LoaderArgs) {
  const app = getApp(context);
  const [settings, zones, methods] = await Promise.all([getSettings(app.db), listZones(app.db), listPaymentMethods(app.db)]);
  const quote = await quoteCart(app.db, readCart(request), settings.checkout.maxQtyPerItem);
  if (!quote.count) throw redirect(params.lang ? "/en/cart" : "/cart");
  return {
    quote, zones, settings: settings.checkout,
    methods: methods.filter((method) => method.kind !== "gateway" && (method.kind === "cod" || method.account_number)),
    // One key per visit to this page. Pressing the button twice, or going back and sending again, gives one order.
    key: crypto.randomUUID(),
  };
}

export async function action({ context, request, params }: Route.ActionArgs) {
  const app = getApp(context);
  const form = await request.formData();
  const fail = (problem: OrderProblem | "check" | "slow_down", errors: Record<string, string> = {}) =>
    data({ problem, errors, values: formValues(form) }, { status: problem === "slow_down" ? 429 : 400 });

  // Hidden from people. Automatic form fillers write something here.
  if (form.get("website")) return fail("failed");
  const parsed = parseForm(checkoutSchema, form);
  if (!parsed.ok) return fail("check", parsed.errors);
  const values = parsed.data;
  // Mobile networks put many customers behind one address, so that limit is wide. The tight one is per phone number.
  const allowed = await Promise.all([withinLimit(app, { name: "order-ip", key: app.ip, max: 60, windowSeconds: 3600 }), withinLimit(app, { name: "order-phone", key: values.phone, max: 10, windowSeconds: 3600 })]);
  if (allowed.includes(false)) return fail("slow_down");

  const { checkout } = await getSettings(app.db);
  const quote = await quoteCart(app.db, readCart(request), checkout.maxQtyPerItem);
  const lines = settledCart(quote);
  const access = await browserToken(request);
  const result = await placeOrder(app, {
    lines, customer: { name: values.name, phone: values.phone, district: values.district, area: values.area, address: values.address, note: values.note },
    paymentMethod: values.payment, payment: { sender: values.sender, reference: values.reference }, idempotencyKey: values.key, locale: params.lang ? "en" : "bn",
    // -1 can never match, so an order sent without a visible total always shows the total first.
    expectedTotal: values.shown_total ?? -1, source: "web", accessTokenHash: access.hash,
  });
  if (!result.ok) return fail(result.problem, result.problem === "reference_needed" || result.problem === "reference_used" ? { reference: result.problem } : result.problem === "no_delivery" ? { district: "no_delivery" } : {});
  const headers = new Headers();
  headers.append("Set-Cookie", access.setCookie);
  headers.append("Set-Cookie", cartCookie(request, []));
  return redirect(`${params.lang ? "/en" : ""}/order/${result.orderNo}?new=1`, { headers });
}

/** After a refused order the summary must show today's prices, so the page data is always fetched again. */
export const shouldRevalidate = () => true;

export const meta = ({ matches }: Route.MetaArgs) => {
  const layout = layoutData(matches);
  return pageSeo({ layout, path: "/checkout", title: layout?.lang === "en" ? "Place your order" : "অর্ডার করুন", hidden: true });
};

export default function Checkout({ loaderData, actionData }: Route.ComponentProps) {
  const { t, to, pick, taka, num, lang } = useLocale();
  const { quote, zones, methods, settings, key } = loaderData;
  const c = t.checkout;
  const navigation = useNavigation();
  const sending = navigation.state !== "idle" && navigation.formMethod === "POST";
  const saved = (actionData?.values ?? {}) as Record<string, string>;
  const [district, setDistrict] = useState(saved.district ?? "");
  const [payment, setPayment] = useState(saved.payment ?? methods[0]?.code ?? "");
  // The key stays the same while this page is open, even when the total is refreshed.
  const [orderKey] = useState(saved.key || key);
  const alert = useRef<HTMLDivElement>(null);
  // A message disappears as soon as its field is touched again.
  const [touched, setTouched] = useState<readonly string[]>([]);
  useEffect(() => {
    setTouched([]);
    if (actionData) alert.current?.focus();
  }, [actionData]);

  const errors = Object.fromEntries(Object.entries(actionData?.errors ?? {}).filter(([field]) => !touched.includes(field)).map(([field, code]) => [field, c.errors[code as keyof typeof c.errors] ?? c.errors.check]));
  const zone = findZone(zones, district);
  const fee = zoneFee(zone, quote.subtotal);
  const total = fee === null ? null : quote.subtotal + fee;
  const method = methods.find((item) => item.code === payment);

  if (!settings.isOpen || !methods.length) {
    return <div className="wrap py-14 text-center"><h1 className="display text-3xl">{c.closed}</h1><p className="mt-2 text-ink-soft">{c.closedText}</p><ButtonLink to={to("/contact")} className="mt-6">{t.nav.contact}</ButtonLink></div>;
  }
  const block = "border-t border-line pt-6";
  return (
    <div className="wrap max-w-5xl pt-6 pb-10 lg:pt-10">
      <h1 className="display text-3xl sm:text-4xl">{c.title}</h1>
      <p className="mt-1 text-ink-soft">{c.noAccount}</p>
      {actionData && (
        <div ref={alert} tabIndex={-1} className="mt-5 outline-none"><Notice tone={actionData.problem === "changed" ? "warn" : "bad"} role="alert" title={c.errors[actionData.problem]} /></div>
      )}
      <Form method="post" noValidate onInput={(event) => { const { name } = event.target as HTMLInputElement; if (name && !touched.includes(name)) setTouched([...touched, name]); }} className="mt-6 grid gap-x-14 gap-y-8 lg:grid-cols-[1.5fr_1fr]">
        <input type="hidden" name="key" value={orderKey} />
        {total !== null && <input type="hidden" name="shown_total" value={total} />}
        <div className="absolute -left-[9999px]" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>

        <div className="space-y-8">
          <fieldset className={cx(block, "space-y-4")}>
            <legend className="float-left mb-4 w-full text-xl font-semibold">{c.who}</legend>
            <TextField label={c.name} name="name" autoComplete="name" required defaultValue={saved.name} error={errors.name} className="clear-both" />
            <TextField label={c.phone} name="phone" type="tel" inputMode="tel" autoComplete="tel" required defaultValue={saved.phone} error={errors.phone} hint={c.phoneHint} placeholder="01XXXXXXXXX" />
          </fieldset>

          <fieldset className={cx(block, "space-y-4")}>
            <legend className="float-left mb-4 w-full text-xl font-semibold">{c.where}</legend>
            <div className="clear-both grid gap-4 sm:grid-cols-2">
              <SelectField label={c.district} name="district" required value={district} onChange={(event) => setDistrict(event.target.value)} error={errors.district} autoComplete="address-level1">
                <option value="">{c.chooseDistrict}</option>
                {DIVISIONS.map((division) => <optgroup key={division.en} label={lang === "bn" ? division.bn : division.en}>{division.districts.map(([code, bn, en]) => <option key={code} value={code}>{lang === "bn" ? bn : en}</option>)}</optgroup>)}
              </SelectField>
              <TextField label={c.area} name="area" note={t.common.optional} autoComplete="address-level2" defaultValue={saved.area} error={errors.area} />
            </div>
            <TextArea label={c.address} name="address" required autoComplete="street-address" defaultValue={saved.address} error={errors.address} hint={c.addressHint} />
            <TextArea label={c.note} name="note" note={t.common.optional} rows={2} defaultValue={saved.note} error={errors.note} />
          </fieldset>

          <fieldset className={block}>
            <legend className="float-left mb-4 w-full text-xl font-semibold">{c.pay}</legend>
            <div className="clear-both space-y-3">
              {methods.map((item) => {
                const active = payment === item.code;
                return (
                  <div key={item.code} className={cx("rounded-tile border-2", active ? "border-leaf-800" : "border-line")}>
                    <label className="flex cursor-pointer items-start gap-3 p-4">
                      <input type="radio" name="payment" value={item.code} checked={active} onChange={() => setPayment(item.code)} className="mt-1 size-5 shrink-0 accent-leaf-700" />
                      <span><span className="block text-lg font-semibold">{pick(item.name_bn, item.name_en)}</span>{item.kind === "cod" && <span className="text-ink-soft">{pick(item.instructions_bn, item.instructions_en)}</span>}</span>
                    </label>
                    {active && item.kind === "manual" && (
                      <div className="space-y-4 px-4 pb-4">
                        <PayTo method={item} amount={total} />
                        <div className="grid gap-4 sm:grid-cols-2">
                          <TextField label={c.manual.reference} name="reference" autoCapitalize="characters" autoComplete="off" required={item.requires_reference === 1} note={item.requires_reference ? undefined : t.common.optional} defaultValue={saved.reference} error={errors.reference} hint={c.manual.referenceHint} />
                          <TextField label={c.manual.sender} name="sender" type="tel" inputMode="tel" note={t.common.optional} defaultValue={saved.sender} error={errors.sender} />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {errors.payment && <p className="font-semibold text-danger">{errors.payment}</p>}
            </div>
          </fieldset>
        </div>

        <section className="h-fit rounded-panel bg-husk-100 p-6 lg:sticky lg:top-24" aria-label={c.summary}>
          <h2 className="text-xl font-semibold">{c.summary}</h2>
          <ul className="mt-3 space-y-2.5 border-b border-husk-300 pb-4">
            {quote.lines.filter((line) => line.qty > 0).map((line) => (
              <li key={line.variantId} className="flex justify-between gap-4 leading-snug">
                <span>{pick(line.nameBn, line.nameEn)}<span className="block text-[0.95rem] text-ink-soft">{[pick(line.labelBn, line.labelEn), `${num(line.qty)} × ${taka(line.unitPrice)}`].filter(Boolean).join(", ")}</span></span>
                <span className="shrink-0 font-semibold">{taka(line.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-2 text-lg" aria-live="polite">
            <div className="flex justify-between gap-4"><dt>{c.subtotal}</dt><dd>{taka(quote.subtotal)}</dd></div>
            <div className="flex justify-between gap-4"><dt>{c.delivery}{zone && <span className="block text-[0.95rem] text-ink-soft">{pick(zone.nameBn, zone.nameEn)}</span>}</dt><dd>{!district ? <span className="text-base text-ink-soft">{c.pickDistrict}</span> : fee === null ? "" : fee === 0 ? c.free : taka(fee)}</dd></div>
            <div className="flex justify-between gap-4 border-t border-husk-300 pt-3 text-xl font-semibold"><dt>{c.total}</dt><dd>{total === null ? "" : taka(total)}</dd></div>
          </dl>
          {district && fee === null && <Notice tone="warn" className="mt-4">{c.noZone} <Link to={to("/contact")} className="font-semibold underline underline-offset-4">{t.nav.contact}</Link></Notice>}
          {zone && pick(zone.noteBn, zone.noteEn) && <p className="mt-3 text-[0.98rem]">{pick(zone.noteBn, zone.noteEn)}</p>}
          {pick(settings.noteBn, settings.noteEn) && <p className="mt-3 text-[0.98rem]">{pick(settings.noteBn, settings.noteEn)}</p>}
          <Button variant="accent" size="lg" className="mt-5 w-full" disabled={sending || (district !== "" && fee === null)}>{sending ? c.placing : c.place}</Button>
          {method?.kind === "cod" && total !== null && <p className="mt-2 text-center text-[0.95rem] text-ink-soft">{t.order.dueCod}: {taka(total)}</p>}
        </section>
      </Form>
    </div>
  );
}
