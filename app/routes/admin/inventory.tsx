import { History } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { z } from "zod";
import { ActionForm, AdminPages, EditRow, Empty, PageHead, Panel, SearchBar, Tabs, Tag, withQuery } from "~/components/admin/parts";
import { Button, ButtonLink, cx, SelectField, TextField } from "~/components/ui";
import { formatNumber } from "~/core/digits";
import { optionalLine, pageNumber, parseForm, recordId, wholeNumber } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { checkFields, done } from "~/server/outcome.server";
import { ADJUST_REASONS, adjustStock, type AdjustResult, listStock, type StockFilter } from "~/server/services/inventory.server";
import type { Route } from "./+types/inventory";

export const middleware = [requireArea("inventory")];

const PAGE_SIZE = 40;
const FILTERS: StockFilter[] = ["all", "low", "out"];

export async function loader({ context, url }: Route.LoaderArgs) {
  const filter = FILTERS.find((item) => item === url.searchParams.get("filter")) ?? "all";
  const page = pageNumber(url);
  return { ...(await listStock(getApp(context), filter, (url.searchParams.get("q") ?? "").slice(0, 80), page, PAGE_SIZE)), filter, page };
}

const schema = z.object({ variantId: recordId("পণ্য"), mode: z.enum(["add", "remove", "set"]), amount: wholeNumber("সংখ্যা", { max: 1_000_000 }), reason: z.enum(ADJUST_REASONS), note: optionalLine("নোট", 200) });
const PROBLEMS: Record<Extract<AdjustResult, { ok: false }>["reason"], string> = {
  missing: "পণ্যটি পাওয়া যায়নি", too_low: "স্টকে যত আছে তার চেয়ে বেশি কমানো যাবে না", no_change: "স্টক আগের মতোই আছে, কিছু বদলায়নি", conflict: "এর মধ্যে অর্ডার এসে স্টক বদলে গেছে। আবার গুনে দিন",
};

export async function action({ context, request }: Route.ActionArgs) {
  const parsed = parseForm(schema, await request.formData());
  if (!parsed.ok) return checkFields(parsed.errors);
  const result = await adjustStock(getApp(context), getAdmin(context), parsed.data);
  return result.ok ? done(`স্টক এখন ${formatNumber(result.balance)}টি।`) : checkFields({ amount: PROBLEMS[result.reason] });
}

const MODES = [["add", "যোগ", "নতুন মাল এসেছে"], ["remove", "কমান", "নষ্ট, হারানো বা নিজে ব্যবহার"], ["set", "গুনে বসান", "হাতে গুনে যত পেয়েছেন"]] as const;

function AdjustForm({ variantId, stock }: { variantId: number; stock: number }) {
  const [mode, setMode] = useState<(typeof MODES)[number][0]>("add");
  return (
    <ActionForm intent="adjust" fields={{ variantId, mode }} clears>
      {({ errors, busy }) => (
        <div className="rounded-control bg-leaf-50 p-4">
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="কী করবেন">{MODES.map(([id, label, hint]) => <button key={id} type="button" aria-pressed={mode === id} title={hint} onClick={() => setMode(id)} className={cx("min-h-10 rounded-control border-2 px-4 font-semibold", mode === id ? "border-leaf-800 bg-white" : "border-transparent text-ink-soft hover:bg-white")}>{label}</button>)}</div>
          <div className="grid gap-3 sm:grid-cols-[9rem_1fr_1fr_auto] sm:items-start">
            <TextField label={mode === "set" ? "এখন মোট কয়টি" : "কয়টি"} name="amount" id={`amount-${variantId}`} inputMode="numeric" required error={errors.amount} placeholder={mode === "set" ? String(stock) : undefined} />
            <SelectField label="কারণ" name="reason" id={`reason-${variantId}`} key={mode} defaultValue={mode === "add" ? "restock" : mode === "remove" ? "damage" : "correction"}><option value="restock">নতুন মাল এসেছে</option><option value="damage">নষ্ট বা হারানো</option><option value="correction">গণনা করে সংশোধন</option></SelectField>
            <TextField label="নোট" name="note" id={`stock-note-${variantId}`} note="ঐচ্ছিক" error={errors.note} />
            <Button disabled={busy} className="sm:mt-8">সেভ করুন</Button>
          </div>
        </div>
      )}
    </ActionForm>
  );
}

export default function Inventory({ loaderData: { rows, total, low, out, filter, page } }: Route.ComponentProps) {
  const [params] = useSearchParams();
  return (
    <>
      <PageHead title="স্টক" actions={<ButtonLink to="/admin/inventory/history" variant="outline" size="sm"><History size={17} aria-hidden />স্টকের ইতিহাস</ButtonLink>}>অর্ডার এলে স্টক নিজে থেকে কমে, বাতিল হলে ফেরত আসে। নতুন মাল এলে বা গুনে মেলাতে এখানে বদলান।</PageHead>
      <Tabs label="স্টকের অবস্থা" items={[{ to: withQuery(params, { filter: null }), label: "সব", active: filter === "all" }, { to: withQuery(params, { filter: "low" }), label: "কম বা শেষ", count: low + out, active: filter === "low" }, { to: withQuery(params, { filter: "out" }), label: "শেষ", count: out, active: filter === "out" }]} />
      <SearchBar placeholder="পণ্যের নাম বা SKU" keep={["filter"]} />
      <Panel className="py-1 sm:py-1">
        {rows.length ? rows.map((row) => (
          <EditRow
            key={row.variant_id} title={<>{row.name_bn}{row.label_bn && <span className="font-normal">, {row.label_bn}</span>}</>} meta={`${row.sku}, ৩০ দিনে বিক্রি ${formatNumber(Math.max(0, row.sold_30d))}টি${row.status !== "published" ? ", দোকানে নেই" : ""}`}
            tags={row.stock_qty === 0 ? <Tag tone="bad">শেষ</Tag> : row.stock_qty <= row.low_stock_threshold ? <Tag tone="warn">{formatNumber(row.stock_qty)}টি, কম</Tag> : <Tag tone="good">{formatNumber(row.stock_qty)}টি</Tag>}
          >
            <AdjustForm variantId={row.variant_id} stock={row.stock_qty} />
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.98rem]"><Link to={`/admin/inventory/history?variant=${row.variant_id}`} className="text-leaf-700 underline underline-offset-4">এই সাইজের ইতিহাস</Link><span className="text-ink-soft">{formatNumber(row.low_stock_threshold)}টি বা কম হলে সতর্ক করা হয়</span></p>
          </EditRow>
        )) : <Empty title={filter === "all" ? "কোনো পণ্য মেলেনি" : "সব পণ্যের স্টক ঠিক আছে"} />}
      </Panel>
      <AdminPages page={page} pageSize={PAGE_SIZE} total={total} href={(next) => withQuery(params, { page: next })} />
    </>
  );
}
