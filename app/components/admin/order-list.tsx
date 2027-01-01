import { Link } from "react-router";
import { PaymentBadge, StatusBadge } from "~/components/admin/parts";
import { cx } from "~/components/ui";
import { formatDateTime } from "~/core/dates";
import { formatNumber, formatTaka } from "~/core/digits";
import { districtName } from "~/core/districts";
import { formatPhone } from "~/core/phone";
import type { OrderListRow } from "~/server/services/orders.server";

interface OrderListProps {
  rows: OrderListRow[];
  /** Turns on the tick boxes for bulk work. */
  chosen?: number[];
  onChoose?: (id: number, on: boolean) => void;
}

/** Only what stands out: a delivered parcel should be paid, an open cash order is always unpaid. */
const showPayment = ({ status, payment_status }: OrderListRow) => (status === "delivered" ? payment_status !== "paid" : payment_status !== "unpaid");

/** One layout for phones and computers: a compact card that becomes a row when there is room. */
export const OrderList = ({ rows, chosen, onChoose }: OrderListProps) => (
  <ul>
    {rows.map((row) => (
      <li key={row.id} className={cx("flex gap-1 border-b border-line last:border-0", chosen?.includes(row.id) && "bg-husk-100")}>
        {onChoose && (
          <label className="flex w-10 shrink-0 cursor-pointer items-start justify-center pt-4">
            <input type="checkbox" checked={chosen?.includes(row.id) ?? false} onChange={(event) => onChoose(row.id, event.target.checked)} className="size-5 accent-leaf-700" />
            <span className="sr-only">বাছাই করুন: {row.order_no}</span>
          </label>
        )}
        <Link to={`/admin/orders/${row.order_no}`} className="grid min-w-0 flex-1 gap-x-5 gap-y-1 py-3 pr-1 leading-snug hover:bg-leaf-50 md:grid-cols-[12.5rem_minmax(0,1fr)_minmax(0,1.1fr)_9.5rem] md:items-center">
          <span className="flex items-baseline justify-between gap-3 md:block"><strong className="font-semibold whitespace-nowrap">{row.order_no}</strong><span className="text-right text-[0.92rem] text-ink-soft md:block md:text-left">{formatDateTime(row.created_at)}</span></span>
          <span className="min-w-0"><span className="block truncate font-semibold">{row.customer_name}</span><span className="block truncate text-ink-soft">{[row.customer_phone && formatPhone(row.customer_phone), districtName(row.district)].filter(Boolean).join(", ")}</span></span>
          <span className="min-w-0 text-ink-soft"><span className="block truncate">{row.first_item}</span><span className="block">{formatNumber(row.item_count)}টি, {row.payment_name}</span></span>
          <span className="mt-1 flex flex-wrap items-center gap-2 md:mt-0 md:justify-end"><strong className="mr-auto text-lg font-semibold md:mr-0 md:w-full md:text-right">{formatTaka(row.total)}</strong><StatusBadge status={row.status} />{showPayment(row) && <PaymentBadge status={row.payment_status} />}</span>
        </Link>
      </li>
    ))}
  </ul>
);
