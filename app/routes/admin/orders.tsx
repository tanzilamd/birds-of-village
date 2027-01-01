import { Download, Plus, Printer, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Form, Link, useFetcher, useSearchParams } from "react-router";
import { OrderList } from "~/components/admin/order-list";
import { AdminPages, Empty, Feedback, PageHead, Panel, SearchBar, Tabs, withQuery } from "~/components/admin/parts";
import { Button, ButtonLink, buttonClass, inputClass } from "~/components/ui";
import { toDateInput, DAY_MS } from "~/core/dates";
import { formatNumber, formatTaka } from "~/core/digits";
import { readOrderSearch } from "~/core/order-filters";
import { isOpen, isOrderStatus, ORDER_STATUSES, PAYMENT_LABEL, PAYMENT_STATUSES, STATUS_LABEL } from "~/core/order-status";
import { idList, pageNumber } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { done, failed, type Outcome } from "~/server/outcome.server";
import { changeStatusMany, listOrders, statusCounts } from "~/server/services/orders.server";
import type { Route } from "./+types/orders";

export const middleware = [requireArea("orders")];

const PAGE_SIZE = 25;

export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const search = readOrderSearch(url.searchParams);
  const page = pageNumber(url);
  const [list, counts] = await Promise.all([listOrders(app, search, page, PAGE_SIZE), statusCounts(app)]);
  return { ...list, counts, page, status: search.status, filtered: Boolean(search.query || search.payment || search.from || search.to), to: search.to === null ? "" : toDateInput(search.to - DAY_MS), from: toDateInput(search.from) };
}

/** Bulk steps cover the everyday moves. Cancelling needs a reason, so it stays on the order's own page. */
const BULK = ["confirmed", "processing", "shipped", "delivered"] as const;

export async function action({ context, request }: Route.ActionArgs) {
  const form = await request.formData();
  const ids = idList.safeParse(form.getAll("ids[]"));
  const to = form.get("to");
  if (!ids.success || !ids.data.length || !isOrderStatus(to) || !BULK.includes(to as (typeof BULK)[number])) return failed("অন্তত একটি অর্ডার বাছাই করুন।");
  const { moved, skipped } = await changeStatusMany(getApp(context), getAdmin(context), ids.data, to);
  const skippedText = skipped ? ` ${formatNumber(skipped)}টি অর্ডার এই ধাপে নেওয়া যায়নি, কারণ সেগুলো এখন অন্য ধাপে আছে।` : "";
  return moved ? done(`${formatNumber(moved)}টি অর্ডার "${STATUS_LABEL.bn[to]}" করা হয়েছে।${skippedText}`) : failed(`কোনো অর্ডার বদলায়নি।${skippedText}`);
}

export default function Orders({ loaderData }: Route.ComponentProps) {
  const { rows, total, sum, counts, page, status, filtered, from, to } = loaderData;
  const [params] = useSearchParams();
  const [chosen, setChosen] = useState<number[]>([]);
  const fetcher = useFetcher<Outcome>();
  // A choice ends when its job is done or another list is opened, never in the middle of choosing.
  useEffect(() => setChosen([]), [params]);
  useEffect(() => {
    if (fetcher.data?.ok) setChosen([]);
  }, [fetcher.data]);
  const open = ORDER_STATUSES.filter(isOpen).filter((item) => item !== "shipped").reduce((all, item) => all + counts[item], 0);
  const tab = (value: string | null) => withQuery(params, { status: value });
  const exportQuery = params.toString();

  return (
    <>
      <PageHead title="অর্ডার" actions={<><a href={`/admin/orders/export${exportQuery ? `?${exportQuery}` : ""}`} className={buttonClass("outline", "sm")}><Download size={17} aria-hidden />CSV নামান</a><ButtonLink to="/admin/orders/new" size="sm"><Plus size={18} aria-hidden />নতুন অর্ডার লিখুন</ButtonLink></>} />
      <Tabs
        label="অর্ডারের ধাপ"
        items={[
          { to: tab(null), label: "সব", active: status === null },
          { to: tab("open"), label: "কাজ বাকি", count: open, active: status === "open" },
          ...ORDER_STATUSES.map((item) => ({ to: tab(item), label: STATUS_LABEL.bn[item], count: isOpen(item) ? counts[item] : undefined, active: status === item })),
        ]}
      />
      <SearchBar placeholder="অর্ডার নম্বর, নাম, ফোন বা ট্র্যাকিং" keep={["status", "payment", "from", "to"]} />
      <details className="group -mt-2 mb-5" open={Boolean(params.get("payment") || from || to)}>
        <summary className="inline-flex min-h-10 items-center font-semibold text-leaf-700 underline underline-offset-4">তারিখ বা পেমেন্ট দিয়ে বাছুন</summary>
        <Form method="get" className="mt-2 flex flex-wrap items-end gap-3 rounded-tile border border-line bg-white p-4">
          {["status", "q"].map((field) => params.get(field) && <input key={field} type="hidden" name={field} value={params.get(field)!} />)}
          <label className="block"><span className="mb-1 block font-semibold">শুরু</span><input type="date" name="from" defaultValue={from} className={inputClass} /></label>
          <label className="block"><span className="mb-1 block font-semibold">শেষ</span><input type="date" name="to" defaultValue={to} className={inputClass} /></label>
          <label className="block"><span className="mb-1 block font-semibold">পেমেন্ট</span><select name="payment" defaultValue={params.get("payment") ?? ""} className={inputClass}><option value="">সব</option>{PAYMENT_STATUSES.map((item) => <option key={item} value={item}>{PAYMENT_LABEL.bn[item]}</option>)}</select></label>
          <Button variant="outline">দেখান</Button>
        </Form>
      </details>
      <Feedback outcome={fetcher.data} />
      <Panel className="sm:px-4 sm:py-1">
        {rows.length ? (
          <>
            <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2 text-ink-soft sm:px-0">
              <label className="flex min-h-10 cursor-pointer items-center gap-3 sm:pl-2.5"><input type="checkbox" className="size-5 accent-leaf-700" checked={chosen.length === rows.length} onChange={(event) => setChosen(event.target.checked ? rows.map((row) => row.id) : [])} />এই পাতার সব</label>
              <span className="pr-3 sm:pr-0">{formatNumber(total)}টি অর্ডার, {formatTaka(sum)}</span>
            </div>
            <OrderList rows={rows} chosen={chosen} onChoose={(id, on) => setChosen(on ? [...chosen, id] : chosen.filter((item) => item !== id))} />
          </>
        ) : filtered || status ? (
          <Empty title="এই বাছাইয়ে কোনো অর্ডার নেই"><ButtonLink to="/admin/orders" variant="outline">সব অর্ডার দেখুন</ButtonLink></Empty>
        ) : (
          <Empty title="এখনো কোনো অর্ডার আসেনি" text="ওয়েবসাইট থেকে অর্ডার এলে সঙ্গে সঙ্গে এখানে দেখা যাবে। ফোনে বা Messenger-এ পাওয়া অর্ডারও এখানে লিখে রাখতে পারেন।"><ButtonLink to="/admin/orders/new" variant="outline">অর্ডার লিখুন</ButtonLink></Empty>
        )}
      </Panel>
      <AdminPages page={page} pageSize={PAGE_SIZE} total={total} href={(next) => withQuery(params, { page: next })} />

      {chosen.length > 0 && (
        <fetcher.Form method="post" className="pop-in sticky bottom-18 z-20 mt-4 flex flex-wrap items-center gap-2 rounded-tile bg-ink p-3 text-white lg:bottom-4">
          {chosen.map((id) => <input key={id} type="hidden" name="ids[]" value={id} />)}
          <span className="mr-1 font-semibold">{formatNumber(chosen.length)}টি বাছাই</span>
          {BULK.map((step) => <button key={step} name="to" value={step} disabled={fetcher.state !== "idle"} className="min-h-10 rounded-control bg-white/15 px-3 leading-tight hover:bg-white/25 disabled:opacity-50">{STATUS_LABEL.bn[step]}</button>)}
          <Link to={`/admin/orders/print?ids=${chosen.join(",")}`} className="inline-flex min-h-10 items-center gap-2 rounded-control bg-white/15 px-3 hover:bg-white/25"><Printer size={17} aria-hidden />প্রিন্ট</Link>
          <button type="button" onClick={() => setChosen([])} className="ml-auto grid size-10 place-content-center rounded-control hover:bg-white/20" aria-label="বাছাই বাদ দিন"><X size={19} aria-hidden /></button>
        </fetcher.Form>
      )}
    </>
  );
}
