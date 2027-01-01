import { MessageCircle, Phone, Plus } from "lucide-react";
import { redirect } from "react-router";
import { z } from "zod";
import { OrderList } from "~/components/admin/order-list";
import { ActionForm, ConfirmButton, Empty, PageHead, Panel } from "~/components/admin/parts";
import { Button, ButtonLink, buttonClass, TextArea, TextField } from "~/components/ui";
import { formatDate } from "~/core/dates";
import { formatNumber, formatTaka } from "~/core/digits";
import { districtName } from "~/core/districts";
import { can } from "~/core/permissions";
import { formatPhone, internationalPhone } from "~/core/phone";
import { line, optionalText, parseForm } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done, failed, notFound, unknownAction } from "~/server/outcome.server";
import { forgetCustomer, getCustomer, saveCustomer } from "~/server/services/customers.server";
import type { Route } from "./+types/customer";

export const middleware = [requireArea("customers")];

export async function loader({ context, params }: Route.LoaderArgs) {
  const detail = await getCustomer(getApp(context), Number(params.id) || 0);
  if (!detail) throw notFound();
  return { ...detail, mayForget: can(getAdmin(context).role, "settings") };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const app = getApp(context);
  const actor = getAdmin(context);
  const id = Number(params.id) || 0;
  const form = await request.formData();
  if (form.get("intent") === "save") {
    const parsed = parseForm(z.object({ name: line("নাম", { min: 2, max: 100 }), notes: optionalText("নোট", 1000) }), form);
    if (!parsed.ok) return checkFields(parsed.errors);
    await saveCustomer(app, actor, { id, ...parsed.data });
    return done("কাস্টমারের তথ্য সেভ হয়েছে।");
  }
  if (form.get("intent") === "forget") {
    if (!can(actor.role, "settings")) return failed("এই কাজের অনুমতি আপনার নেই।");
    if ((await forgetCustomer(app, actor, id)) === "open_orders") return failed("এই কাস্টমারের অর্ডার এখনো চলছে। অর্ডার শেষ বা বাতিল হওয়ার পর তথ্য মোছা যাবে।");
    throw redirect("/admin/customers");
  }
  return unknownAction();
}

export default function Customer({ loaderData: { customer, orders, mayForget } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title={customer.name} back={{ to: "/admin/customers", label: "সব কাস্টমার" }} actions={<ButtonLink to={`/admin/orders/new?${orders[0] ? `from=${orders[0].order_no}` : `phone=${customer.phone}`}`} size="sm"><Plus size={17} aria-hidden />নতুন অর্ডার</ButtonLink>} />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.7fr]">
        <div className="space-y-5">
          <Panel>
            <p className="text-lg font-semibold">{formatPhone(customer.phone)}</p>
            <p className="text-ink-soft">{[customer.address, districtName(customer.district)].filter(Boolean).join(", ")}</p>
            <div className="mt-3 flex flex-wrap gap-2"><a href={`tel:${customer.phone}`} className={buttonClass("primary", "sm")}><Phone size={16} aria-hidden />ফোন করুন</a><a href={`https://wa.me/${internationalPhone(customer.phone)}`} target="_blank" rel="noreferrer" className={buttonClass("outline", "sm")}><MessageCircle size={16} aria-hidden />WhatsApp</a></div>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 leading-snug">
              {[["মোট অর্ডার", `${formatNumber(customer.orders)}টি`], ["ডেলিভারি নিয়েছেন", `${formatNumber(customer.delivered)}টি`], ["বাতিল বা ফেরত", `${formatNumber(customer.failed)}টি`], ["মোট কেনাকাটা", formatTaka(customer.spent)]].map(([label, value]) => <div key={label}><dt className="text-[0.95rem] text-ink-soft">{label}</dt><dd className="text-xl font-semibold">{value}</dd></div>)}
            </dl>
            <p className="mt-3 text-[0.95rem] text-ink-faint">প্রথম অর্ডার {formatDate(customer.created_at)}</p>
          </Panel>
          <Panel title="নাম ও নোট">
            <ActionForm intent="save" className="space-y-3">
              {({ errors, busy }) => <><TextField label="নাম" name="name" defaultValue={customer.name} error={errors.name} /><TextArea label="ভেতরের নোট" name="notes" rows={3} defaultValue={customer.notes} error={errors.notes} hint="অর্ডারের পাতাতেও দেখা যাবে। কাস্টমার দেখবেন না" /><Button variant="outline" size="sm" disabled={busy}>সেভ করুন</Button></>}
            </ActionForm>
          </Panel>
          {mayForget && (
            <Panel title="তথ্য মুছে ফেলা" text="কাস্টমার নিজের তথ্য মুছতে বললে এটি ব্যবহার করুন। নাম, ফোন আর ঠিকানা মুছে যাবে, টাকার হিসাব থাকবে।">
              <ActionForm intent="forget">{({ busy }) => <ConfirmButton variant="danger" size="sm" disabled={busy} ask={`${customer.name}-এর নাম, ফোন ও ঠিকানা চিরতরে মুছে ফেলবেন? এটি ফেরানো যাবে না।`}>তথ্য মুছুন</ConfirmButton>}</ActionForm>
            </Panel>
          )}
        </div>
        <Panel title="অর্ডার" className="pb-1">{orders.length ? <OrderList rows={orders} /> : <Empty title="কোনো অর্ডার নেই" />}</Panel>
      </div>
    </>
  );
}
