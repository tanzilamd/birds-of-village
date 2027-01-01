import { Link, useSearchParams } from "react-router";
import { AdminPages, Empty, PageHead, Panel, SearchBar, Tag, withQuery } from "~/components/admin/parts";
import { cx } from "~/components/ui";
import { formatDate } from "~/core/dates";
import { formatNumber, formatTaka } from "~/core/digits";
import { districtName } from "~/core/districts";
import { formatPhone } from "~/core/phone";
import { pageNumber } from "~/core/validation";
import { getApp, requireArea } from "~/server/context.server";
import { type CustomerSort, listCustomers } from "~/server/services/customers.server";
import type { Route } from "./+types/customers";

export const middleware = [requireArea("customers")];

const PAGE_SIZE = 30;
const SORTS: Array<[CustomerSort, string]> = [["recent", "সাম্প্রতিক"], ["orders", "বেশি অর্ডার"], ["spent", "বেশি কেনাকাটা"]];

export async function loader({ context, url }: Route.LoaderArgs) {
  const sort = SORTS.find(([id]) => id === url.searchParams.get("sort"))?.[0] ?? "recent";
  const page = pageNumber(url);
  return { ...(await listCustomers(getApp(context), { query: (url.searchParams.get("q") ?? "").slice(0, 80), district: "", sort, page, pageSize: PAGE_SIZE })), sort, page };
}

export default function Customers({ loaderData: { rows, total, sort, page } }: Route.ComponentProps) {
  const [params] = useSearchParams();
  return (
    <>
      <PageHead title="কাস্টমার">{formatNumber(total)} জন</PageHead>
      <SearchBar placeholder="নাম বা ফোন নম্বর" keep={["sort"]} />
      <p className="mb-3 flex flex-wrap items-center gap-1" role="group" aria-label="সাজান">{SORTS.map(([id, label]) => <Link key={id} to={withQuery(params, { sort: id === "recent" ? null : id })} aria-current={sort === id ? "true" : undefined} className={cx("rounded-control px-3 py-1.5", sort === id ? "bg-leaf-100 font-semibold text-leaf-900" : "text-ink-soft hover:bg-white")}>{label}</Link>)}</p>
      <Panel className="py-1 sm:py-1">
        {rows.length ? (
          <ul>
            {rows.map((row) => (
              <li key={row.id} className="border-b border-line last:border-0">
                <Link to={`/admin/customers/${row.id}`} className="grid gap-x-6 gap-y-1 py-3 leading-snug hover:text-leaf-700 md:grid-cols-[1.2fr_1fr_1fr] md:items-center">
                  <span><strong className="font-semibold">{row.name}</strong><span className="block text-ink-soft">{formatPhone(row.phone)}, {districtName(row.district)}</span></span>
                  <span className="flex flex-wrap gap-2"><Tag>{formatNumber(row.orders)}টি অর্ডার</Tag>{row.failed > 0 && <Tag tone="bad">{formatNumber(row.failed)}টি বাতিল বা ফেরত</Tag>}</span>
                  <span className="text-ink-soft md:text-right"><strong className="font-semibold text-ink">{formatTaka(row.spent)}</strong>{row.last_order_at && <span className="ml-2 md:ml-0 md:block">শেষ অর্ডার {formatDate(row.last_order_at)}</span>}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <Empty title={params.get("q") ? "এই নামে বা নম্বরে কেউ নেই" : "এখনো কোনো কাস্টমার নেই"} text={params.get("q") ? undefined : "অর্ডার এলে কাস্টমারের তালিকা নিজে থেকেই তৈরি হবে।"} />}
      </Panel>
      <AdminPages page={page} pageSize={PAGE_SIZE} total={total} href={(next) => withQuery(params, { page: next })} />
    </>
  );
}
