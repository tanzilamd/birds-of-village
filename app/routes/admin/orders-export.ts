import { toCsv } from "~/core/csv";
import { toDateInput, toExportDateTime } from "~/core/dates";
import { districtName } from "~/core/districts";
import { readOrderSearch } from "~/core/order-filters";
import { PAYMENT_LABEL, STATUS_LABEL } from "~/core/order-status";
import { formatPhone } from "~/core/phone";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { csvFile } from "~/server/http.server";
import { audit } from "~/server/services/audit.server";
import { exportOrders } from "~/server/services/orders.server";
import type { Route } from "./+types/orders-export";

export const middleware = [requireArea("orders")];

const HEADERS = ["অর্ডার নম্বর", "তারিখ", "ধাপ", "নাম", "ফোন", "জেলা", "থানা বা এলাকা", "ঠিকানা", "নোট", "পণ্য", "পণ্যের দাম", "ছাড়", "ডেলিভারি চার্জ", "মোট", "পেমেন্ট পদ্ধতি", "পেমেন্ট", "পাওয়া গেছে", "বাকি", "কুরিয়ার", "ট্র্যাকিং", "ডেলিভারির তারিখ"];

/** The same filters as the list on screen. The dash in phone numbers stops spreadsheets from dropping the first zero. */
export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const rows = await exportOrders(app, readOrderSearch(url.searchParams));
  await audit(app, getAdmin(context), { action: "orders.exported", entityType: "order", summary: `${rows.length}টি অর্ডার` });
  const csv = toCsv(HEADERS, rows.map((row) => [
    row.order_no, toExportDateTime(row.created_at), STATUS_LABEL.bn[row.status], row.customer_name, formatPhone(row.customer_phone, "en"), districtName(row.district), row.area, row.address, row.note, row.items,
    row.subtotal, row.discount, row.delivery_fee, row.total, row.payment_method, PAYMENT_LABEL.bn[row.payment_status], row.paid, Math.max(0, row.total - row.paid), row.courier_name, row.tracking_code, toExportDateTime(row.delivered_at),
  ]));
  return csvFile(csv, `orders-${toDateInput(app.now)}.csv`);
}
