import { Printer } from "lucide-react";
import { Empty, PageHead } from "~/components/admin/parts";
import { Button, Notice } from "~/components/ui";
import { formatDate } from "~/core/dates";
import { formatNumber, formatTaka } from "~/core/digits";
import { districtName } from "~/core/districts";
import { formatPhone } from "~/core/phone";
import { getApp, requireArea } from "~/server/context.server";
import { getOrdersForPrint } from "~/server/services/orders.server";
import { getSettings } from "~/server/services/settings.server";
import type { Route } from "./+types/orders-print";

export const middleware = [requireArea("orders")];

export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const ids = (url.searchParams.get("ids") ?? "").split(",").map(Number).filter((id) => Number.isInteger(id) && id > 0);
  const [orders, { store, contact }] = await Promise.all([getOrdersForPrint(app, ids), getSettings(app.db)]);
  return { orders, shop: { name: store.name, phone: contact.phone, address: contact.addressBn } };
}

/** One order per sheet. The amount to collect is the largest text, because that is what the rider needs. */
export default function PrintOrders({ loaderData: { orders, shop } }: Route.ComponentProps) {
  if (!orders.length) return <Empty title="প্রিন্ট করার মতো অর্ডার বাছাই করা হয়নি" />;
  const unchecked = orders.filter(({ order }) => order.payment_status === "submitted").map(({ order }) => order.order_no);
  return (
    <>
      <div className="no-print"><PageHead title={`${formatNumber(orders.length)}টি চালান`} back={{ to: "/admin/orders", label: "সব অর্ডার" }} actions={<Button type="button" onClick={() => window.print()}><Printer size={18} aria-hidden />প্রিন্ট করুন</Button>}>A5 বা A4 কাগজে প্রিন্ট করতে পারেন। প্রতিটি অর্ডার আলাদা পাতায় আসবে।</PageHead>
        {unchecked.length > 0 && <Notice tone="warn" role="alert" title="আগে পেমেন্ট মিলিয়ে নিন" className="mx-auto mb-4 max-w-2xl">{unchecked.join(", ")}: কাস্টমার Transaction ID দিয়েছেন, এখনো মেলানো হয়নি। এখন প্রিন্ট করলে চালানে পুরো টাকা সংগ্রহ করতে লেখা থাকবে।</Notice>}
      </div>
      {orders.map(({ order, items, methodName, paid, due }) => (
        <article key={order.id} className="mx-auto mb-6 max-w-2xl bg-white p-6 print:mb-0 print:max-w-none print:break-after-page print:p-0 print:text-[13px]">
          <header className="flex items-start justify-between gap-6 border-b-2 border-ink pb-3">
            <div className="leading-snug"><p className="text-xl font-semibold">{shop.name}</p>{shop.phone && <p>{formatPhone(shop.phone)}</p>}{shop.address && <p className="max-w-xs">{shop.address}</p>}</div>
            <div className="text-right leading-snug"><p className="text-lg font-semibold">{order.order_no}</p><p>{formatDate(order.created_at)}</p>{order.tracking_code && <p>{order.courier_name} {order.tracking_code}</p>}</div>
          </header>
          <div className="grid grid-cols-[1.4fr_1fr] gap-6 py-4">
            <div className="leading-snug"><p className="text-ink-soft">প্রাপক</p><p className="text-lg font-semibold">{order.customer_name}</p><p className="text-lg">{formatPhone(order.customer_phone)}</p><p>{[order.address, order.area].filter(Boolean).join(", ")}</p><p className="font-semibold">{districtName(order.district)}</p></div>
            <div className="self-start border-2 border-ink p-3 text-center leading-snug"><p>{due > 0 ? "সংগ্রহ করতে হবে" : "পরিশোধিত"}</p><p className="text-2xl font-semibold">{formatTaka(due)}</p><p className="text-ink-soft">{methodName}</p></div>
          </div>
          <table className="w-full border-collapse">
            <thead><tr className="border-y border-ink text-left"><th className="py-1.5 font-semibold">পণ্য</th><th className="py-1.5 pl-3 text-right font-semibold">দর</th><th className="py-1.5 pl-3 text-right font-semibold">পরিমাণ</th><th className="py-1.5 pl-3 text-right font-semibold">মোট</th></tr></thead>
            <tbody>{items.map((item) => <tr key={item.id} className="border-b border-line"><td className="py-1.5">{item.product_name}{item.variant_label && `, ${item.variant_label}`}</td><td className="py-1.5 pl-3 text-right">{formatTaka(item.unit_price)}</td><td className="py-1.5 pl-3 text-right">{formatNumber(item.qty)}</td><td className="py-1.5 pl-3 text-right">{formatTaka(item.line_total)}</td></tr>)}</tbody>
          </table>
          <dl className="mt-3 ml-auto w-64 max-w-full">
            <div className="flex justify-between"><dt>পণ্যের দাম</dt><dd>{formatTaka(order.subtotal)}</dd></div>
            {order.discount > 0 && <div className="flex justify-between"><dt>ছাড়</dt><dd>{formatTaka(-order.discount)}</dd></div>}
            <div className="flex justify-between"><dt>ডেলিভারি চার্জ</dt><dd>{formatTaka(order.delivery_fee)}</dd></div>
            <div className="flex justify-between border-t border-ink pt-1 font-semibold"><dt>সর্বমোট</dt><dd>{formatTaka(order.total)}</dd></div>
            {paid > 0 && <div className="flex justify-between"><dt>পাওয়া গেছে</dt><dd>{formatTaka(paid)}</dd></div>}
          </dl>
          {order.note && <p className="mt-3 border-t border-line pt-2">কাস্টমারের নোট: {order.note}</p>}
        </article>
      ))}
    </>
  );
}
