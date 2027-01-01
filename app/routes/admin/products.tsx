import { Download, Plus, Star, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useFetcher, useNavigate, useSearchParams } from "react-router";
import { AdminPages, Empty, Feedback, PageHead, Panel, PublishTag, SearchBar, Tabs, Tag, withQuery } from "~/components/admin/parts";
import { Thumb } from "~/components/admin/thumb";
import { ButtonLink, buttonClass, cx, inputClass } from "~/components/ui";
import { formatNumber, formatTaka } from "~/core/digits";
import { idList, pageNumber } from "~/core/validation";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { done, failed, type Outcome } from "~/server/outcome.server";
import { type BulkAction, bulkProducts, listAdminProducts } from "~/server/services/products.server";
import { listAllTaxonomy } from "~/server/services/taxonomy.server";
import type { Route } from "./+types/products";

export const middleware = [requireArea("catalog")];

const PAGE_SIZE = 25;
const STATUSES = ["published", "draft", "archived"];

export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const page = pageNumber(url);
  const status = STATUSES.find((item) => item === url.searchParams.get("status")) ?? "";
  const categoryId = Number(url.searchParams.get("category")) || null;
  const [list, categories] = await Promise.all([listAdminProducts(app, { query: (url.searchParams.get("q") ?? "").slice(0, 80), status, categoryId, page, pageSize: PAGE_SIZE }), listAllTaxonomy(app, "categories")]);
  return { ...list, page, status, categoryId, categories: categories.map(({ id, name_bn }) => ({ id, name: name_bn })) };
}

const BULK: Array<[BulkAction, string]> = [["publish", "প্রকাশ"], ["draft", "খসড়া"], ["feature", "বাছাই করা পণ্যে দিন"], ["unfeature", "বাছাই থেকে বাদ"], ["confirm_birds", "পাখির তালিকা ঠিক আছে"], ["archive", "আর্কাইভ"]];

export async function action({ context, request }: Route.ActionArgs) {
  const form = await request.formData();
  const ids = idList.safeParse(form.getAll("ids[]"));
  const job = BULK.find(([id]) => id === form.get("job"))?.[0];
  if (!ids.success || !ids.data.length || !job) return failed("অন্তত একটি পণ্য বাছাই করুন।");
  const { changed, skipped } = await bulkProducts(getApp(context), getAdmin(context), ids.data, job);
  const rest = skipped ? ` ${formatNumber(skipped)}টি বদলায়নি${job === "publish" ? ", দাম দেওয়া নেই অথবা আগে থেকেই প্রকাশিত" : ""}।` : "";
  return changed ? done(`${formatNumber(changed)}টি পণ্য বদলেছে।${rest}`) : failed(`কোনো পণ্য বদলায়নি।${rest}`);
}

export default function Products({ loaderData: { rows, total, page, status, categoryId, categories } }: Route.ComponentProps) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<number[]>([]);
  const fetcher = useFetcher<Outcome>();
  // A choice ends when its job is done or another list is opened, never in the middle of choosing.
  useEffect(() => setChosen([]), [params]);
  useEffect(() => {
    if (fetcher.data?.ok) setChosen([]);
  }, [fetcher.data]);
  return (
    <>
      <PageHead title="পণ্য" actions={<><a href="/admin/products/export" className={buttonClass("outline", "sm")}><Download size={17} aria-hidden />CSV নামান</a><ButtonLink to="/admin/products/import" variant="outline" size="sm"><Upload size={17} aria-hidden />CSV থেকে যোগ</ButtonLink><ButtonLink to="/admin/products/new" size="sm"><Plus size={18} aria-hidden />নতুন পণ্য</ButtonLink></>} />
      <Tabs label="পণ্যের অবস্থা" items={[{ to: withQuery(params, { status: null }), label: "সব", active: status === "" }, { to: withQuery(params, { status: "published" }), label: "প্রকাশিত", active: status === "published" }, { to: withQuery(params, { status: "draft" }), label: "খসড়া", active: status === "draft" }, { to: withQuery(params, { status: "archived" }), label: "আর্কাইভ", active: status === "archived" }]} />
      <SearchBar placeholder="পণ্যের নাম বা SKU" keep={["status", "category"]}>
        <select value={categoryId ?? ""} onChange={(event) => void navigate(withQuery(params, { category: event.target.value }))} className={cx(inputClass, "max-w-56 pr-9")} aria-label="ক্যাটাগরি"><option value="">সব ক্যাটাগরি</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
      </SearchBar>
      <Feedback outcome={fetcher.data} />
      <Panel className="sm:px-4 sm:py-1">
        {rows.length ? (
          <ul>
            {rows.map((row) => (
              <li key={row.id} className={cx("flex items-center gap-1 border-b border-line last:border-0", chosen.includes(row.id) && "bg-husk-100")}>
                <label className="flex w-10 shrink-0 cursor-pointer justify-center self-stretch pt-5"><input type="checkbox" checked={chosen.includes(row.id)} onChange={(event) => setChosen(event.target.checked ? [...chosen, row.id] : chosen.filter((item) => item !== row.id))} className="size-5 accent-leaf-700" /><span className="sr-only">বাছাই করুন: {row.name_bn}</span></label>
                <Link to={`/admin/products/${row.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-3 leading-snug hover:text-leaf-700 sm:gap-4 sm:pr-1">
                  <Thumb image={row.image} art={row.art} className="size-15" />
                  <span className="min-w-0 flex-1"><strong className="font-semibold">{row.name_bn}</strong>{row.is_featured === 1 && <Star size={15} className="ml-1.5 inline fill-millet-500 text-millet-600" aria-label="বাছাই করা পণ্য" />}<span className="block text-[0.95rem] text-ink-soft">{row.category || "ক্যাটাগরি নেই"}{row.sizes > 1 && `, ${formatNumber(row.sizes)}টি সাইজ`}</span></span>
                  <span className="flex shrink-0 flex-col items-end gap-1"><strong className="font-semibold">{row.low_price ? `${formatTaka(row.low_price)}${row.high_price !== row.low_price ? " থেকে" : ""}` : "দাম নেই"}</strong><span className="flex flex-wrap justify-end gap-1.5">{row.stock === 0 ? <Tag tone="bad">স্টক শেষ</Tag> : row.low > 0 ? <Tag tone="warn">স্টক কম</Tag> : null}{row.birds_unconfirmed === 1 && <Tag tone="warn">পাখি নিশ্চিত করা বাকি</Tag>}{row.status !== "published" && <PublishTag status={row.status} />}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        ) : params.get("q") || status || categoryId ? (
          <Empty title="এই বাছাইয়ে কোনো পণ্য নেই"><ButtonLink to="/admin/products" variant="outline">সব পণ্য দেখুন</ButtonLink></Empty>
        ) : (
          <Empty title="এখনো কোনো পণ্য নেই" text="নাম, দাম, স্টক আর ছবি দিয়ে প্রথম পণ্য যোগ করুন। অনেক পণ্য একসঙ্গে দিতে চাইলে CSV ফাইল ব্যবহার করুন।"><ButtonLink to="/admin/products/new">পণ্য যোগ করুন</ButtonLink></Empty>
        )}
      </Panel>
      <AdminPages page={page} pageSize={PAGE_SIZE} total={total} href={(next) => withQuery(params, { page: next })} />
      {chosen.length > 0 && (
        <fetcher.Form method="post" className="pop-in sticky bottom-18 z-20 mt-4 flex flex-wrap items-center gap-2 rounded-tile bg-ink p-3 text-white lg:bottom-4">
          {chosen.map((id) => <input key={id} type="hidden" name="ids[]" value={id} />)}
          <span className="mr-1 font-semibold">{formatNumber(chosen.length)}টি বাছাই</span>
          {BULK.map(([job, label]) => <button key={job} name="job" value={job} disabled={fetcher.state !== "idle"} className="min-h-10 rounded-control bg-white/15 px-3 leading-tight hover:bg-white/25 disabled:opacity-50">{label}</button>)}
          <button type="button" onClick={() => setChosen([])} className="ml-auto min-h-10 rounded-control px-3 hover:bg-white/20">থাক</button>
        </fetcher.Form>
      )}
    </>
  );
}
