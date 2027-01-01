import { Copy, MessageCircle, MessageSquareText, Pencil, Phone, Printer, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { z } from "zod";
import { ActionForm, FoldPanel, linkStyle, PageHead, Panel, PaymentBadge, StatusBadge, Tag } from "~/components/admin/parts";
import { DistrictField } from "~/components/admin/district-field";
import { CopyButton } from "~/components/store/copy";
import { Button, ButtonLink, buttonClass, Check, cx, inputClass, Notice, SelectField, TextArea, TextField } from "~/components/ui";
import { formatDateTime } from "~/core/dates";
import { formatNumber, formatTaka } from "~/core/digits";
import { districtName, isDistrict } from "~/core/districts";
import { fillTemplate } from "~/core/message-templates";
import { canMove, isOrderStatus, nextStep, type OrderStatus, STATUS_ACTION_BN, STATUS_LABEL, TRANSITIONS } from "~/core/order-status";
import { can } from "~/core/permissions";
import { formatPhone, internationalPhone, normalizePhone } from "~/core/phone";
import { checkbox, line, optionalLine, optionalText, parseForm, recordId, wholeNumber } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, failed, notFound, unknownAction } from "~/server/outcome.server";
import { listTemplates } from "~/server/services/content.server";
import { customerStats } from "~/server/services/customers.server";
import { addNote, type ChangeResult, changeStatus, editOrder, getOrder, markRefunded, normalizeOrderNo, type PaymentResult, recordPayment, reviewPayment, saveCourier } from "~/server/services/orders.server";
import { getSettings, listPaymentMethods } from "~/server/services/settings.server";
import type { Route } from "./+types/order";

export const middleware = [requireArea("orders")];

export async function loader({ context, params }: Route.LoaderArgs) {
  const app = getApp(context);
  const orderNo = normalizeOrderNo(params.orderNo);
  const detail = orderNo ? await getOrder(app, { orderNo }) : null;
  if (!detail) throw notFound();
  const [history, templates, settings, methods] = await Promise.all([customerStats(app, detail.order.customer_id), listTemplates(app.db), getSettings(app.db), listPaymentMethods(app.db, { includeDisabled: true })]);
  const { order, items, due } = detail;
  const values = {
    নাম: order.customer_name, অর্ডার: order.order_no, মোট: formatTaka(order.total), বাকি: due ? formatTaka(due) : "", পণ্য: items.map((item) => `${[item.product_name, item.variant_label].filter(Boolean).join(", ")} × ${formatNumber(item.qty)}`).join("\n"),
    কুরিয়ার: order.courier_name, ট্র্যাকিং: order.tracking_code, লিংক: `${app.origin}/track?order=${order.order_no}`, দোকান: settings.store.name,
  };
  return {
    ...detail, history, mayPay: can(getAdmin(context).role, "payments"),
    messages: templates.map((template) => ({ code: template.code, name: template.name, text: fillTemplate(template.body, values) })),
    methods: methods.filter((method) => method.kind !== "gateway").map(({ code, name_bn }) => ({ code, name: name_bn })),
  };
}

const CHANGE_ERRORS: Record<Extract<ChangeResult, { ok: false }>["reason"], string> = {
  missing: "অর্ডারটি পাওয়া যায়নি।", not_allowed: "এই অবস্থা থেকে ওই কাজ করা যায় না।", conflict: "এর মধ্যে অন্য কেউ অর্ডারটি বদলেছেন। পাতাটি নতুন করে দেখে আবার চেষ্টা করুন।",
};
const PAY_ERRORS: Record<Extract<PaymentResult, { ok: false }>["reason"], string> = {
  missing: "পেমেন্টটি পাওয়া যায়নি।", closed: "এই অর্ডারে আর পেমেন্ট নেওয়া যাবে না।", used: "এই Transaction ID আগে অন্য অর্ডারে ব্যবহার হয়েছে।", too_many: "অনেকবার চেষ্টা হয়েছে।", handled: "এই পেমেন্ট এর মধ্যে দেখা হয়ে গেছে।",
};

const statusSchema = z.object({ to: z.string(), message: optionalLine("কাস্টমারের জন্য কথা", 300), reason: optionalLine("কারণ", 300), courierName: optionalLine("কুরিয়ারের নাম", 80), trackingCode: optionalLine("ট্র্যাকিং নম্বর", 80), restock: checkbox });
const editSchema = z.object({
  name: line("নাম", { min: 2, max: 100 }), phone: line("মোবাইল নম্বর"), district: z.string(), area: optionalLine("এলাকা", 100), address: line("ঠিকানা", { min: 4, max: 300 }), note: optionalText("নোট", 500),
  discount: wholeNumber("ছাড়"), deliveryFee: wholeNumber("ডেলিভারি চার্জ"),
});
const reviewSchema = z.object({ paymentId: recordId("পেমেন্ট"), decision: z.enum(["accept", "reject"]), amount: wholeNumber("টাকার পরিমাণ"), note: optionalLine("নোট", 200) });
const recordSchema = z.object({ method: z.string().min(1), amount: wholeNumber("টাকার পরিমাণ", { min: 1 }), reference: optionalLine("Transaction ID", 60), note: optionalLine("নোট", 200) });
const courierSchema = z.object({ courierName: optionalLine("কুরিয়ারের নাম", 80), trackingCode: optionalLine("ট্র্যাকিং নম্বর", 80), deliveryNote: optionalText("ভেতরের নোট", 500) });

export async function action({ context, params, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const orderNo = normalizeOrderNo(params.orderNo);
  const order = orderNo ? await app.db.first<{ id: number }>("SELECT id FROM orders WHERE order_no = ?", orderNo) : null;
  if (!order) throw notFound();
  const form = await request.formData();
  const intent = form.get("intent");
  const orderId = order.id;

  if (intent === "status") {
    const parsed = parseForm(statusSchema, form);
    if (!parsed.ok) return checkFields(parsed.errors);
    const { to, ...change } = parsed.data;
    if (!isOrderStatus(to)) return unknownAction();
    if (["cancelled", "returned"].includes(to) && !change.reason) return checkFields({ reason: "কারণ লিখুন, পরে হিসাব মেলাতে কাজে লাগবে" });
    const result = await changeStatus(app, actor, { orderId, to, ...change });
    return result.ok ? done(`অর্ডার এখন "${STATUS_LABEL.bn[to]}"।`) : failed(CHANGE_ERRORS[result.reason]);
  }
  if (intent === "note") {
    const parsed = parseForm(z.object({ message: line("নোট", { max: 1000 }) }), form);
    if (!parsed.ok) return checkFields(parsed.errors);
    await addNote(app, actor, orderId, parsed.data.message);
    return done("নোট রাখা হয়েছে।");
  }
  if (intent === "edit") {
    const parsed = parseForm(editSchema, form);
    if (!parsed.ok) return checkFields(parsed.errors);
    const phone = normalizePhone(parsed.data.phone);
    if (!phone) return checkFields({ phone: "সঠিক মোবাইল নম্বর লিখুন, যেমন 01712345678" });
    if (!isDistrict(parsed.data.district)) return checkFields({ district: "জেলা বাছুন" });
    const result = await editOrder(app, actor, { orderId, ...parsed.data, phone });
    return result.ok ? done("অর্ডারের তথ্য বদলানো হয়েছে।") : failed(result.reason === "not_allowed" ? "পার্সেল পাঠানোর পর এই তথ্য বদলানো যায় না।" : CHANGE_ERRORS[result.reason]);
  }
  if (intent === "courier") {
    const parsed = parseForm(courierSchema, form);
    if (!parsed.ok) return checkFields(parsed.errors);
    await saveCourier(app, actor, { orderId, ...parsed.data });
    return done("কুরিয়ারের তথ্য সেভ হয়েছে।");
  }

  // Everything about money needs its own permission.
  if (!can(actor.role, "payments")) return failed("পেমেন্টের কাজ করার অনুমতি আপনার নেই।");
  if (intent === "review-payment") {
    const parsed = parseForm(reviewSchema, form);
    if (!parsed.ok) return checkFields(parsed.errors);
    const { decision, ...review } = parsed.data;
    const result = await reviewPayment(app, actor, { ...review, accept: decision === "accept" });
    return result.ok ? done(decision === "accept" ? "পেমেন্ট গ্রহণ করা হয়েছে।" : "পেমেন্ট মেলেনি বলে জানানো হয়েছে।") : failed(PAY_ERRORS[result.reason]);
  }
  if (intent === "record-payment") {
    const parsed = parseForm(recordSchema, form);
    if (!parsed.ok) return checkFields(parsed.errors);
    const methods = await listPaymentMethods(app.db, { includeDisabled: true });
    if (!methods.some((method) => method.code === parsed.data.method)) return unknownAction();
    const result = await recordPayment(app, actor, { orderId, ...parsed.data });
    return result.ok ? done("পেমেন্ট যোগ হয়েছে।") : failed(PAY_ERRORS[result.reason]);
  }
  if (intent === "refund") {
    const result = await markRefunded(app, actor, orderId);
    return result.ok ? done("টাকা ফেরত দেওয়া হয়েছে বলে লেখা হলো।") : failed("শুধু বাতিল বা ফেরত অর্ডারে, টাকা পাওয়া থাকলেই এটি করা যায়।");
  }
  return unknownAction();
}

export const meta = ({ params }: Route.MetaArgs) => [{ title: `${params.orderNo} | অর্ডার` }, { name: "robots", content: "noindex, nofollow" }];

type Data = Route.ComponentProps["loaderData"];

export default function OrderPage({ loaderData }: Route.ComponentProps) {
  const { order, items, payments, paid, due, mayPay, method, history } = loaderData;
  const editable = ["new", "pending", "confirmed", "processing"].includes(order.status);
  const closed = order.status === "cancelled" || order.status === "returned";
  const address = [order.address, order.area, districtName(order.district)].filter(Boolean).join(", ");
  const paymentFirst = payments.some((payment) => payment.status === "submitted");
  // Two columns on a computer. On a phone the columns dissolve and `order-*` lines the panels up by urgency.
  const column = "contents lg:block lg:min-w-0 lg:space-y-5";
  return (
    <>
      <PageHead
        title={<span className="flex flex-wrap items-center gap-3">{order.order_no}<StatusBadge status={order.status} /><PaymentBadge status={order.payment_status} /></span>} back={{ to: "/admin/orders", label: "সব অর্ডার" }}
        actions={<><ButtonLink to={`/admin/orders/print?ids=${order.id}`} variant="outline" size="sm"><Printer size={17} aria-hidden />প্রিন্ট</ButtonLink><ButtonLink to={`/admin/orders/new?from=${order.order_no}`} variant="outline" size="sm"><RotateCcw size={16} aria-hidden />একই অর্ডার আবার</ButtonLink></>}
      >
        {formatDateTime(order.created_at)}, {order.source === "web" ? "ওয়েবসাইট থেকে" : "হাতে লেখা"}{order.locale === "en" && ", ইংরেজি পাতা থেকে"}
      </PageHead>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.45fr_1fr]">
        <div className={column}>
          <StatusPanel key={order.status} data={loaderData} />

          <Panel title="পণ্য ও হিসাব" className="order-4 min-w-0">
            <ul className="border-t border-line">
              {items.map((item) => (
                <li key={item.id} className="flex justify-between gap-4 border-b border-line py-2.5 leading-snug">
                  <span><strong className="font-semibold">{item.product_name}</strong>{item.variant_label && `, ${item.variant_label}`}<span className="block text-[0.95rem] text-ink-soft">{formatNumber(item.qty)} × {formatTaka(item.unit_price)}, {item.sku}</span></span>
                  <strong className="shrink-0 font-semibold">{formatTaka(item.line_total)}</strong>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1">
              <Row label="পণ্যের দাম" value={formatTaka(order.subtotal)} />
              {order.discount > 0 && <Row label="ছাড়" value={formatTaka(-order.discount)} />}
              <Row label={`ডেলিভারি চার্জ${order.delivery_zone_name ? `, ${order.delivery_zone_name}` : ""}`} value={formatTaka(order.delivery_fee)} />
              <Row label="সর্বমোট" value={formatTaka(order.total)} strong />
              {paid > 0 && <Row label="পাওয়া গেছে" value={formatTaka(paid)} />}
              {due > 0 && !closed && <Row label={method?.kind === "cod" ? "ডেলিভারির সময় নিতে হবে" : "বাকি"} value={formatTaka(due)} strong />}
            </dl>
          </Panel>

          <PaymentPanel data={loaderData} mayPay={mayPay} closed={closed} className={cx("min-w-0", paymentFirst ? "order-2" : "order-5")} />
          <Timeline events={loaderData.events} />
        </div>

        <div className={column}>
          <Panel title="কাস্টমার" className="order-3 min-w-0" actions={order.customer_id ? <Link to={`/admin/customers/${order.customer_id}`} className={linkStyle}>সব তথ্য</Link> : undefined}>
            <p className="text-lg font-semibold">{order.customer_name}</p>
            {order.customer_phone && (
              <>
                <p>{formatPhone(order.customer_phone)}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={`tel:${order.customer_phone}`} className={buttonClass("primary", "sm")}><Phone size={16} aria-hidden />ফোন করুন</a>
                  <a href={`https://wa.me/${internationalPhone(order.customer_phone)}`} target="_blank" rel="noreferrer" className={buttonClass("outline", "sm")}><MessageCircle size={16} aria-hidden />WhatsApp</a>
                </div>
              </>
            )}
            {address && <p className="mt-3 border-t border-line pt-3">{address}</p>}
            {address && <div className="mt-2"><CopyButton value={[order.customer_name, order.customer_phone, address].join("\n")} label="নাম-ঠিকানা কপি" done="কপি হয়েছে" /></div>}
            {order.note && <Notice tone="warn" title="কাস্টমার লিখেছেন" className="mt-4">{order.note}</Notice>}
            {history && <p className="mt-4 flex flex-wrap gap-2"><Tag>{formatNumber(history.orders)}টি অর্ডার</Tag><Tag tone="good">{formatNumber(history.delivered)}টি নিয়েছেন</Tag>{history.failed > 0 && <Tag tone="bad">{formatNumber(history.failed)}টি বাতিল বা ফেরত</Tag>}</p>}
            {history?.notes && <p className="mt-3 text-ink-soft">নোট: {history.notes}</p>}
          </Panel>
          <Messages messages={loaderData.messages} phone={order.customer_phone} />
          <Panel title="কুরিয়ার" className="order-7 min-w-0">
            <ActionForm intent="courier" className="space-y-3">
              {({ errors, busy }) => (
                <>
                  <TextField label="কুরিয়ারের নাম" name="courierName" defaultValue={order.courier_name} error={errors.courierName} />
                  <TextField label="ট্র্যাকিং নম্বর" name="trackingCode" defaultValue={order.tracking_code} error={errors.trackingCode} hint="কাস্টমার নিজের অর্ডার পাতায় দেখতে পাবেন" />
                  <TextArea label="ভেতরের নোট" name="deliveryNote" rows={2} defaultValue={order.delivery_note} error={errors.deliveryNote} hint="কাস্টমার দেখতে পাবেন না" />
                  <Button variant="outline" size="sm" disabled={busy}>সেভ করুন</Button>
                </>
              )}
            </ActionForm>
          </Panel>
          {editable && <div className="order-8 min-w-0"><EditPanel order={order} /></div>}
        </div>
      </div>
    </>
  );
}

const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => <div className={cx("flex justify-between gap-4", strong && "text-lg font-semibold")}><dt>{label}</dt><dd>{value}</dd></div>;

/** Shows the one likely next step as the main button. The other steps open on request. */
function StatusPanel({ data }: { data: Data }) {
  const { order, method, payments, due, mayPay } = data;
  const main = nextStep(order.status);
  const others = TRANSITIONS[order.status].filter((step) => step !== main);
  const [chosen, setChosen] = useState<OrderStatus | null>(main);
  const waiting = payments.some((payment) => payment.status === "submitted");
  if (!chosen && !others.length) {
    return (
      <Panel title={order.status === "cancelled" ? "অর্ডারটি বাতিল" : "পার্সেল ফেরত এসেছে"} className="order-1 min-w-0">
        <p>{order.close_reason && <>কারণ: {order.close_reason}. </>}{order.stock_state === "restored" ? "পণ্য আবার স্টকে যোগ হয়েছে।" : "পণ্য স্টকে ফেরত যোগ হয়নি।"}</p>
      </Panel>
    );
  }
  const step = chosen;
  const needsReason = step === "cancelled" || step === "returned";
  return (
    <Panel title={order.status === "delivered" ? "ডেলিভারি সম্পন্ন" : "পরের কাজ"} className="order-1 min-w-0">
      {step ? (
        <ActionForm intent="status" key={step} fields={{ to: step }}>
          {({ errors, busy }) => (
            <div className="space-y-4">
              {waiting && step === "confirmed" && <Notice tone="warn" title="পেমেন্ট এখনো মেলানো হয়নি">{mayPay ? "নিচে পেমেন্টের অংশে মিলিয়ে নিয়ে তারপর নিশ্চিত করুন।" : "যাঁর অনুমতি আছে তাঁকে পেমেন্ট মিলিয়ে দেখতে বলুন।"}</Notice>}
              {step === "shipped" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="কুরিয়ারের নাম" name="courierName" defaultValue={order.courier_name} id="ship-courier" error={errors.courierName} />
                  <TextField label="ট্র্যাকিং নম্বর" name="trackingCode" defaultValue={order.tracking_code} id="ship-code" note="ঐচ্ছিক" error={errors.trackingCode} />
                </div>
              )}
              {step === "delivered" && method?.kind === "cod" && due > 0 && <Notice tone="info">এটি দিলে {formatTaka(due)} ক্যাশ পাওয়া গেছে বলে হিসাবে যোগ হবে।</Notice>}
              {needsReason && <TextField label="কারণ" name="reason" required error={errors.reason} hint="শুধু আপনারা দেখবেন" placeholder={step === "cancelled" ? "যেমন: ফোনে পাওয়া যায়নি" : "যেমন: কাস্টমার পার্সেল নেননি"} />}
              {step === "returned" && <Check name="restock" defaultChecked label="পণ্য ভালো আছে, স্টকে ফেরত দিন" hint="নষ্ট হয়ে থাকলে টিক তুলে দিন" />}
              {step === "cancelled" && <p className="text-ink-soft">পণ্যগুলো নিজে থেকেই স্টকে ফেরত যাবে।{payments.some((payment) => payment.status === "verified") && " টাকা পাওয়া হয়ে থাকলে কাস্টমারকে ফেরত দিয়ে নিচে লিখে রাখুন।"}</p>}
              <div className="flex flex-wrap items-center gap-3">
                <Button variant={needsReason ? "danger" : "accent"} size="lg" disabled={busy}>{busy ? "হচ্ছে…" : STATUS_ACTION_BN[step]}</Button>
                {step !== main && <Button type="button" variant="quiet" onClick={() => setChosen(main)}>থাক</Button>}
              </div>
            </div>
          )}
        </ActionForm>
      ) : <p className="text-ink-soft">পার্সেল পরে ফেরত এলে নিচের বোতাম চাপুন।</p>}
      {others.filter((other) => other !== step).length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          {others.filter((other) => other !== step && canMove(order.status, other)).map((other) => <Button key={other} type="button" variant="outline" size="sm" onClick={() => setChosen(other)}>{STATUS_ACTION_BN[other]}</Button>)}
        </div>
      )}
    </Panel>
  );
}

function PaymentPanel({ data, mayPay, closed, className }: { data: Data; mayPay: boolean; closed: boolean; className: string }) {
  const { order, payments, method, due, paid, methods } = data;
  const [adding, setAdding] = useState(false);
  const LABEL = { submitted: <Tag tone="warn">যাচাই বাকি</Tag>, verified: <Tag tone="good">পাওয়া গেছে</Tag>, rejected: <Tag tone="bad">মেলেনি</Tag> };
  return (
    <Panel title="পেমেন্ট" text={method?.name_bn ?? order.payment_method} className={className}>
      {payments.length ? (
        <ul className="border-t border-line">
          {payments.map((payment) => (
            <li key={payment.id} className="border-b border-line py-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><span><strong className="font-semibold">{formatTaka(payment.amount)}</strong>, {payment.method_name}</span>{LABEL[payment.status]}</div>
              <p className="text-ink-soft">{payment.reference && <>Transaction ID <strong className="font-semibold text-ink">{payment.reference}</strong>, </>}{payment.sender_number && <>পাঠিয়েছেন {formatPhone(payment.sender_number)}, </>}{formatDateTime(payment.created_at)}</p>
              {payment.review_note && <p className="text-ink-soft">{payment.review_note}</p>}
              {payment.status === "submitted" && mayPay && <PaymentReview paymentId={payment.id} amount={payment.amount} />}
            </li>
          ))}
        </ul>
      ) : <p className="text-ink-soft">{method?.kind === "cod" ? "ক্যাশ অন ডেলিভারি। পার্সেল পৌঁছালে টাকা পাওয়া যাবে।" : "কাস্টমার এখনো Transaction ID দেননি।"}</p>}
      {mayPay && (
        <div className="mt-4 flex flex-wrap gap-2">
          {!closed && due > 0 && !adding && <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)}>নিজে পেমেন্ট যোগ করুন</Button>}
          {closed && paid > 0 && order.payment_status !== "refunded" && (
            <ActionForm intent="refund">{({ busy }) => <Button variant="outline" size="sm" disabled={busy} onClick={(event) => { if (!window.confirm(`কাস্টমারকে ${formatTaka(paid)} ফেরত দিয়েছেন? এটি শুধু হিসাবে লিখে রাখে, টাকা পাঠায় না।`)) event.preventDefault(); }}>টাকা ফেরত দিয়েছি</Button>}</ActionForm>
          )}
        </div>
      )}
      {adding && (
        <ActionForm intent="record-payment" className="mt-4 rounded-control bg-leaf-50 p-4" onDone={() => setAdding(false)}>
          {({ errors, busy }) => (
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="কীভাবে পেয়েছেন" name="method" defaultValue={order.payment_method}>{methods.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</SelectField>
              <TextField label="কত টাকা" name="amount" inputMode="numeric" defaultValue={due} error={errors.amount} required />
              <TextField label="Transaction ID" name="reference" note="ঐচ্ছিক" error={errors.reference} />
              <TextField label="নোট" name="note" note="ঐচ্ছিক" error={errors.note} />
              <div className="flex gap-2 sm:col-span-2"><Button size="sm" disabled={busy}>যোগ করুন</Button><Button type="button" variant="quiet" size="sm" onClick={() => setAdding(false)}>থাক</Button></div>
            </div>
          )}
        </ActionForm>
      )}
    </Panel>
  );
}

function PaymentReview({ paymentId, amount }: { paymentId: number; amount: number }) {
  return (
    <ActionForm intent="review-payment" fields={{ paymentId }} className="mt-3 rounded-control bg-husk-100 p-4">
      {({ errors, busy }) => (
        <>
          <p className="mb-3">নিজের bKash বা Nagad অ্যাপে এই Transaction ID আর টাকা মিলিয়ে দেখে তারপর গ্রহণ করুন।</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="কত টাকা এসেছে" name="amount" id={`amount-${paymentId}`} inputMode="numeric" defaultValue={amount} error={errors.amount} />
            <TextField label="নোট" name="note" id={`note-${paymentId}`} note="ঐচ্ছিক" error={errors.note} hint="না মিললে কাস্টমারও দেখবেন" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2"><Button name="decision" value="accept" size="sm" disabled={busy}>টাকা পেয়েছি, গ্রহণ করুন</Button><Button name="decision" value="reject" variant="outline" size="sm" disabled={busy}>মেলেনি</Button></div>
        </>
      )}
    </ActionForm>
  );
}

/** Ready-made texts. Nothing is sent by the website: WhatsApp or the phone's own SMS app opens with the text filled in. */
function Messages({ messages, phone }: { messages: Data["messages"]; phone: string }) {
  const [code, setCode] = useState(messages[0]?.code ?? "");
  const chosen = messages.find((message) => message.code === code);
  const [edited, setEdited] = useState<Record<string, string>>({});
  if (!chosen || !phone) return null;
  const text = edited[code] ?? chosen.text;
  const query = encodeURIComponent(text);
  return (
    <Panel title="কাস্টমারকে মেসেজ" className="order-6 min-w-0" actions={<Link to="/admin/settings/messages" className="grid size-9 place-content-center rounded-control text-leaf-700 hover:bg-leaf-50" aria-label="মেসেজের লেখা বদলান"><Pencil size={17} aria-hidden /></Link>}>
      <select value={code} onChange={(event) => setCode(event.target.value)} className={inputClass} aria-label="কোন মেসেজ">{messages.map((message) => <option key={message.code} value={message.code}>{message.name}</option>)}</select>
      <textarea value={text} onChange={(event) => setEdited({ ...edited, [code]: event.target.value })} rows={7} className={cx(inputClass, "mt-2")} aria-label="মেসেজের লেখা" />
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={`https://wa.me/${internationalPhone(phone)}?text=${query}`} target="_blank" rel="noreferrer" className={buttonClass("primary", "sm")}><MessageCircle size={16} aria-hidden />WhatsApp-এ খুলুন</a>
        <a href={`sms:${phone}?body=${query}`} className={buttonClass("outline", "sm")}><MessageSquareText size={16} aria-hidden />SMS</a>
        <CopyText text={text} />
      </div>
    </Panel>
  );
}

function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return <Button type="button" variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}><Copy size={16} aria-hidden />{copied ? "কপি হয়েছে" : "কপি"}</Button>;
}

function EditPanel({ order }: { order: Data["order"] }) {
  return (
    <FoldPanel title="ঠিকানা, ছাড় বা চার্জ বদলান">
      <ActionForm intent="edit" className="space-y-4" key={order.updated_at}>
        {({ errors, busy }) => (
          <>
            <TextField label="নাম" name="name" id="edit-name" defaultValue={order.customer_name} error={errors.name} />
            <TextField label="মোবাইল নম্বর" name="phone" id="edit-phone" inputMode="tel" defaultValue={order.customer_phone} error={errors.phone} />
            <DistrictField defaultValue={order.district} error={errors.district} />
            <TextField label="থানা বা এলাকা" name="area" defaultValue={order.area} error={errors.area} />
            <TextArea label="পুরো ঠিকানা" name="address" rows={2} defaultValue={order.address} error={errors.address} />
            <TextArea label="কাস্টমারের নোট" name="note" id="edit-note" rows={2} defaultValue={order.note} error={errors.note} />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="ছাড় (৳)" name="discount" inputMode="numeric" defaultValue={order.discount} error={errors.discount} />
              <TextField label="ডেলিভারি চার্জ (৳)" name="deliveryFee" inputMode="numeric" defaultValue={order.delivery_fee} error={errors.deliveryFee} />
            </div>
            <p className="text-[0.95rem] text-ink-soft">পণ্য বা পরিমাণ বদলাতে হলে অর্ডারটি বাতিল করে "একই অর্ডার আবার" দিয়ে নতুন করে লিখুন। তাহলে স্টকের হিসাব ঠিক থাকে।</p>
            <Button variant="outline" disabled={busy}>বদল সেভ করুন</Button>
          </>
        )}
      </ActionForm>
    </FoldPanel>
  );
}

function Timeline({ events }: { events: Data["events"] }) {
  return (
    <Panel title="কী কী হয়েছে" className="order-9 min-w-0">
      <ActionForm intent="note" clears className="mb-4 flex flex-wrap items-start gap-2">
        {({ errors, busy }) => <><div className="min-w-56 flex-1"><input name="message" placeholder="ভেতরের নোট লিখুন, কাস্টমার দেখবেন না" aria-label="ভেতরের নোট" className={inputClass} maxLength={1000} />{errors.message && <p className="mt-1 font-semibold text-danger">{errors.message}</p>}</div><Button variant="outline" disabled={busy}>নোট রাখুন</Button></>}
      </ActionForm>
      <ol>
        {events.toReversed().map((event) => (
          <li key={event.id} className={cx("border-t border-line py-2.5 leading-snug", event.type === "note" && "-mx-2 rounded-control border-transparent bg-husk-100 px-2")}>
            <p>{event.type === "status" && event.to_status ? <strong className="font-semibold">{STATUS_LABEL.bn[event.to_status]}</strong> : null}{event.type === "status" && event.message ? ": " : ""}{event.type === "courier" ? `কুরিয়ার: ${event.message}` : event.message}</p>
            <p className="text-[0.92rem] text-ink-faint">{event.actor_name || "কাস্টমার"}, {formatDateTime(event.created_at)}{!event.is_public && ", শুধু ভেতরের"}</p>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
