import { Minus, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { redirect } from "react-router";
import { z } from "zod";
import { DistrictField } from "~/components/admin/district-field";
import { ActionForm, Empty, PageHead, Panel } from "~/components/admin/parts";
import { Button, ButtonLink, cx, inputClass, SelectField, TextArea, TextField } from "~/components/ui";
import { findZone, zoneFee } from "~/core/delivery";
import { formatNumber, formatTaka, toLatinDigits } from "~/core/digits";
import { isDistrict } from "~/core/districts";
import { normalizePhone } from "~/core/phone";
import { searchTerms, toSearchText } from "~/core/text";
import { jsonList, line, optionalLine, optionalNumber, optionalText, parseForm, wholeNumber } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, failed } from "~/server/outcome.server";
import { getOrder, normalizeOrderNo, type OrderProblem, placeOrder } from "~/server/services/orders.server";
import { listSellable } from "~/server/services/products.server";
import { listPaymentMethods, listZones } from "~/server/services/settings.server";
import type { Route } from "./+types/order-new";

export const middleware = [requireArea("orders")];

export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const from = normalizeOrderNo(url.searchParams.get("from") ?? "");
  const [goods, zones, methods, source] = await Promise.all([listSellable(app), listZones(app.db), listPaymentMethods(app.db, { includeDisabled: true }), from ? getOrder(app, { orderNo: from }) : null]);
  const known = new Set(goods.map((item) => item.id));
  const order = source?.order;
  return {
    goods, zones, key: crypto.randomUUID(),
    methods: methods.filter((method) => method.kind !== "gateway").map(({ code, name_bn }) => ({ code, name: name_bn })),
    start: {
      lines: (source?.items ?? []).filter((item) => item.variant_id !== null && known.has(item.variant_id)).map((item) => ({ variantId: item.variant_id!, qty: item.qty })),
      name: order?.customer_name ?? "", phone: order?.customer_phone ?? url.searchParams.get("phone") ?? "", district: order?.district ?? "", area: order?.area ?? "", address: order?.address ?? "", method: order?.payment_method ?? "cod",
    },
  };
}

const schema = z.object({
  key: z.uuid(), lines: jsonList(z.object({ variantId: z.number().int().positive(), qty: z.number().int().min(1).max(999) }), 60),
  name: line("নাম", { min: 2, max: 100 }), phone: line("মোবাইল নম্বর"), district: z.string(), area: optionalLine("এলাকা", 100), address: line("ঠিকানা", { min: 4, max: 300 }), note: optionalText("নোট", 500),
  method: z.string().min(1), reference: optionalLine("Transaction ID", 60), discount: wholeNumber("ছাড়"), deliveryFee: optionalNumber("ডেলিভারি চার্জ"),
});

const PROBLEMS: Record<OrderProblem, string> = {
  empty: "অন্তত একটি পণ্য যোগ করুন।", closed: "এখন অর্ডার নেওয়া বন্ধ আছে।", changed: "এর মধ্যে কোনো পণ্যের দাম বা স্টক বদলেছে। পাতাটি নতুন করে খুলে আবার দেখুন।", min_order: "অর্ডারের পরিমাণ কম।",
  no_delivery: "এই জেলার ডেলিভারি চার্জ সেট করা নেই। নিচে চার্জ নিজে লিখে দিন।", bad_payment: "পেমেন্ট পদ্ধতি বাছুন।", reference_needed: "Transaction ID দিন।", reference_used: "এই Transaction ID আগে অন্য অর্ডারে ব্যবহার হয়েছে।", failed: "অর্ডার রাখা যায়নি। আবার চেষ্টা করুন।",
};

export async function action({ context, request }: Route.ActionArgs) {
  const app = getApp(context);
  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) return checkFields(parsed.errors);
  const { data: values } = parsed;
  const phone = normalizePhone(values.phone);
  if (!phone) return checkFields({ phone: "সঠিক মোবাইল নম্বর লিখুন, যেমন 01712345678" });
  if (!isDistrict(values.district)) return checkFields({ district: "জেলা বাছুন" });
  const result = await placeOrder(app, {
    lines: values.lines.map((item) => ({ ...item, seenPrice: 0 })), customer: { name: values.name, phone, district: values.district, area: values.area, address: values.address, note: values.note },
    paymentMethod: values.method, payment: values.reference ? { sender: "", reference: values.reference } : null, idempotencyKey: values.key, locale: "bn", expectedTotal: null, source: "admin",
    adminTerms: { actor: getAdmin(context), discount: values.discount, deliveryFee: values.deliveryFee }, accessTokenHash: null,
  });
  if (!result.ok) return failed(PROBLEMS[result.problem]);
  throw redirect(`/admin/orders/${result.orderNo}`);
}

export default function NewOrder({ loaderData }: Route.ComponentProps) {
  const { goods, zones, methods, key, start } = loaderData;
  const [lines, setLines] = useState(start.lines);
  const [district, setDistrict] = useState(start.district);
  const [discountText, setDiscount] = useState("0");
  const [feeText, setFee] = useState("");
  const [query, setQuery] = useState("");
  const byId = useMemo(() => new Map(goods.map((item) => [item.id, item])), [goods]);
  const words = searchTerms(query);
  const matches = words.length ? goods.filter((item) => words.every((word) => toSearchText(item.name, item.label, item.sku).includes(word))).slice(0, 8) : [];
  const toNumber = (text: string) => Number(toLatinDigits(text).replace(/\D/g, "")) || 0;
  const subtotal = lines.reduce((sum, item) => sum + (byId.get(item.variantId)?.price ?? 0) * item.qty, 0);
  const automatic = zoneFee(findZone(zones, district), subtotal);
  const fee = feeText.trim() === "" ? automatic : toNumber(feeText);
  const discount = Math.min(toNumber(discountText), subtotal);
  const change = (variantId: number, qty: number) => setLines(qty < 1 ? lines.filter((item) => item.variantId !== variantId) : lines.map((item) => (item.variantId === variantId ? { ...item, qty } : item)));
  const add = (variantId: number) => {
    setLines(lines.some((item) => item.variantId === variantId) ? lines.map((item) => (item.variantId === variantId ? { ...item, qty: item.qty + 1 } : item)) : [...lines, { variantId, qty: 1 }]);
    setQuery("");
  };

  if (!goods.length) return <><PageHead title="নতুন অর্ডার লিখুন" back={{ to: "/admin/orders", label: "সব অর্ডার" }} /><Panel><Empty title="আগে পণ্য প্রকাশ করুন" text="প্রকাশিত পণ্য থেকেই অর্ডার লেখা যায়।"><ButtonLink to="/admin/products/new">পণ্য যোগ করুন</ButtonLink></Empty></Panel></>;

  return (
    <>
      <PageHead title="নতুন অর্ডার লিখুন" back={{ to: "/admin/orders", label: "সব অর্ডার" }}>ফোনে, Messenger-এ বা দোকানে পাওয়া অর্ডার এখানে লিখলে স্টক আর হিসাব নিজে থেকেই মিলবে।</PageHead>
      <ActionForm intent="create" fields={{ key, lines: JSON.stringify(lines) }}>
        {({ errors, busy }) => (
          <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
            <div className="space-y-5">
              <Panel title="কী কী নেবেন">
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (matches[0]) add(matches[0].id); } }} placeholder="পণ্যের নাম বা SKU লিখুন" aria-label="পণ্য খুঁজুন" className={inputClass} autoComplete="off" />
                {words.length > 0 && (
                  <ul className="mt-1 rounded-control border border-line p-1">
                    {matches.map((item) => (
                      <li key={item.id}><button type="button" onClick={() => add(item.id)} disabled={item.stock < 1} className="flex min-h-12 w-full items-center gap-3 rounded-control px-3 py-1.5 text-left leading-snug hover:bg-leaf-50 disabled:opacity-50"><Plus size={18} className="shrink-0 text-leaf-700" aria-hidden /><span className="flex-1">{item.name}{item.label && `, ${item.label}`}<span className="block text-[0.92rem] text-ink-soft">{item.stock ? `${formatNumber(item.stock)}টি আছে` : "স্টক শেষ"}, {item.sku}</span></span><strong className="font-semibold">{formatTaka(item.price)}</strong></button></li>
                    ))}
                    {!matches.length && <li className="px-3 py-2 text-ink-soft">এই নামে প্রকাশিত পণ্য নেই</li>}
                  </ul>
                )}
                <ul className="mt-4 border-t border-line">
                  {lines.map((item) => {
                    const goodsItem = byId.get(item.variantId)!;
                    const short = item.qty > goodsItem.stock;
                    return (
                      <li key={item.variantId} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3 leading-snug">
                        <span className="min-w-40 flex-1"><strong className="font-semibold">{goodsItem.name}</strong>{goodsItem.label && `, ${goodsItem.label}`}<span className={cx("block text-[0.95rem]", short ? "font-semibold text-danger" : "text-ink-soft")}>{short ? `স্টকে আছে মাত্র ${formatNumber(goodsItem.stock)}টি` : `${formatTaka(goodsItem.price)} প্রতিটি`}</span></span>
                        <span className="flex items-center rounded-control border border-[#9db0a5]"><button type="button" className="grid size-10 place-content-center" onClick={() => change(item.variantId, item.qty - 1)} aria-label={`কমান: ${goodsItem.name}`}><Minus size={17} aria-hidden /></button><strong className="min-w-8 text-center font-semibold">{formatNumber(item.qty)}</strong><button type="button" className="grid size-10 place-content-center" onClick={() => change(item.variantId, item.qty + 1)} aria-label={`বাড়ান: ${goodsItem.name}`}><Plus size={17} aria-hidden /></button></span>
                        <strong className="w-20 text-right font-semibold">{formatTaka(goodsItem.price * item.qty)}</strong>
                        <button type="button" onClick={() => change(item.variantId, 0)} className="grid size-10 place-content-center rounded-control text-danger hover:bg-danger-soft" aria-label={`সরান: ${goodsItem.name}`}><Trash2 size={18} aria-hidden /></button>
                      </li>
                    );
                  })}
                  {!lines.length && <li className="py-6 text-center text-ink-soft">উপরে পণ্য খুঁজে যোগ করুন</li>}
                </ul>
              </Panel>
              <Panel title="কাস্টমার">
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="নাম" name="name" defaultValue={start.name} error={errors.name} />
                  <TextField label="মোবাইল নম্বর" name="phone" inputMode="tel" defaultValue={start.phone} error={errors.phone} />
                  <DistrictField defaultValue={start.district} error={errors.district} onChange={setDistrict} />
                  <TextField label="থানা বা এলাকা" name="area" note="ঐচ্ছিক" defaultValue={start.area} error={errors.area} />
                  <TextArea label="পুরো ঠিকানা" name="address" rows={2} className="sm:col-span-2" defaultValue={start.address} error={errors.address} />
                  <TextArea label="নোট" name="note" note="ঐচ্ছিক" rows={2} className="sm:col-span-2" error={errors.note} />
                </div>
              </Panel>
            </div>
            <Panel title="হিসাব" className="lg:sticky lg:top-20">
              <div className="space-y-4">
                <SelectField label="পেমেন্ট" name="method" defaultValue={start.method} error={errors.method}>{methods.map((method) => <option key={method.code} value={method.code}>{method.name}</option>)}</SelectField>
                <TextField label="Transaction ID" name="reference" note="পেয়ে থাকলে" error={errors.reference} hint="দিলে পেমেন্টটি যাচাইয়ের তালিকায় আসবে" />
                <div className="grid grid-cols-2 gap-3">
                  <TextField label="ছাড় (৳)" name="discount" inputMode="numeric" value={discountText} onChange={(event) => setDiscount(event.target.value)} error={errors.discount} />
                  <TextField label="ডেলিভারি (৳)" name="deliveryFee" inputMode="numeric" value={feeText} onChange={(event) => setFee(event.target.value)} placeholder={automatic === null ? "লিখুন" : formatNumber(automatic)} error={errors.deliveryFee} />
                </div>
                <p className="text-[0.95rem] text-ink-soft">ডেলিভারির ঘর ফাঁকা রাখলে জেলার চার্জ বসবে। দোকান থেকে নিলে ০ লিখুন।</p>
                <dl className="space-y-1 border-t border-line pt-3">
                  <div className="flex justify-between"><dt>পণ্যের দাম</dt><dd>{formatTaka(subtotal)}</dd></div>
                  {discount > 0 && <div className="flex justify-between"><dt>ছাড়</dt><dd>{formatTaka(-discount)}</dd></div>}
                  <div className="flex justify-between"><dt>ডেলিভারি</dt><dd>{fee === null ? "জেলা বাছুন বা লিখুন" : formatTaka(fee)}</dd></div>
                  <div className="flex justify-between text-xl font-semibold"><dt>সর্বমোট</dt><dd>{formatTaka(subtotal - discount + (fee ?? 0))}</dd></div>
                </dl>
                <Button size="lg" variant="accent" className="w-full" disabled={busy || !lines.length}>{busy ? "রাখা হচ্ছে…" : "অর্ডার রাখুন"}</Button>
              </div>
            </Panel>
          </div>
        )}
      </ActionForm>
    </>
  );
}
