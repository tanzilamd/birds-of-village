import { Link, useSearchParams } from "react-router";
import { AdminPages, Empty, linkStyle, PageHead, Panel, withQuery } from "~/components/admin/parts";
import { cx } from "~/components/ui";
import { formatDateTime } from "~/core/dates";
import { formatNumber } from "~/core/digits";
import { pageNumber } from "~/core/validation";
import { getApp, requireArea } from "~/server/context.server";
import { listMovements, MOVEMENT_LABEL } from "~/server/services/inventory.server";
import type { Route } from "./+types/inventory-history";

export const middleware = [requireArea("inventory")];

const PAGE_SIZE = 50;

export async function loader({ context, url }: Route.LoaderArgs) {
  const page = pageNumber(url);
  const only = { variantId: Number(url.searchParams.get("variant")) || null, productId: Number(url.searchParams.get("product")) || null };
  const { rows, total } = await listMovements(getApp(context), only, page, PAGE_SIZE);
  return { rows: rows.map((row) => ({ ...row, label: MOVEMENT_LABEL[row.reason] ?? row.reason })), total, page, filtered: Boolean(only.variantId || only.productId) };
}

export default function InventoryHistory({ loaderData: { rows, total, page, filtered } }: Route.ComponentProps) {
  const [params] = useSearchParams();
  return (
    <>
      <PageHead title="স্টকের ইতিহাস" back={{ to: "/admin/inventory", label: "স্টক" }} actions={filtered && <Link to="/admin/inventory/history" className={linkStyle}>সব পণ্যের ইতিহাস</Link>}>প্রতিটি যোগ-বিয়োগ এখানে থাকে, মোছা যায় না।</PageHead>
      <Panel className="py-1 sm:py-1">
        {rows.length ? (
          <ul>
            {rows.map((row) => (
              <li key={row.id} className="grid grid-cols-[1fr_auto] gap-x-4 border-b border-line py-2.5 leading-snug last:border-0">
                <span><strong className="font-semibold">{row.name}</strong> <span className="text-[0.95rem] text-ink-soft">{row.sku}</span><span className="block text-ink-soft">{row.label}{row.order_no && <>, <Link to={`/admin/orders/${row.order_no}`} className="text-leaf-700 underline underline-offset-4">{row.order_no}</Link></>}{row.note && `, ${row.note}`}</span><span className="block text-[0.92rem] text-ink-faint">{row.admin_name ?? "ওয়েবসাইট"}, {formatDateTime(row.created_at)}</span></span>
                <span className="text-right"><strong className={cx("text-lg font-semibold", row.delta > 0 ? "text-leaf-700" : "text-danger")}>{row.delta > 0 ? "+" : "-"}{formatNumber(Math.abs(row.delta))}</strong><span className="block text-[0.95rem] text-ink-soft">থাকল {formatNumber(row.balance_after)}টি</span></span>
              </li>
            ))}
          </ul>
        ) : <Empty title="এখনো কোনো ইতিহাস নেই" />}
      </Panel>
      <AdminPages page={page} pageSize={PAGE_SIZE} total={total} href={(next) => withQuery(params, { page: next })} />
    </>
  );
}
