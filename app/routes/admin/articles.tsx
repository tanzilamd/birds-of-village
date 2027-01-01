import { Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { Empty, PageHead, Panel, PublishTag, SearchBar, Tabs, Tag, withQuery } from "~/components/admin/parts";
import { ButtonLink, Notice } from "~/components/ui";
import { formatDate } from "~/core/dates";
import { formatNumber } from "~/core/digits";
import { getApp, requireArea } from "~/server/context.server";
import { listAdminArticles, REVIEW_LABEL } from "~/server/services/content.server";
import type { Route } from "./+types/articles";

export const middleware = [requireArea("content")];

export async function loader({ context, url }: Route.LoaderArgs) {
  const kind = url.searchParams.get("kind") ?? "";
  const status = url.searchParams.get("status") ?? "";
  const rows = await listAdminArticles(getApp(context), { kind, status, query: (url.searchParams.get("q") ?? "").slice(0, 80) });
  return { kind, rows: rows.map((row) => ({ ...row, review: REVIEW_LABEL[row.review_status] })), waiting: rows.filter((row) => row.review_status === "needs_review").length };
}

export default function Articles({ loaderData: { rows, kind, waiting } }: Route.ComponentProps) {
  const [params] = useSearchParams();
  return (
    <>
      <PageHead title="গাইড ও ব্লগ" actions={<><ButtonLink to="/admin/topics" variant="outline" size="sm">বিষয় সাজান</ButtonLink><ButtonLink to="/admin/articles/new" size="sm"><Plus size={18} aria-hidden />নতুন লেখা</ButtonLink></>} />
      <Tabs label="লেখার ধরন" items={[{ to: withQuery(params, { kind: null }), label: "সব", active: kind === "" }, { to: withQuery(params, { kind: "guide" }), label: "গাইড", active: kind === "guide" }, { to: withQuery(params, { kind: "blog" }), label: "ব্লগ", active: kind === "blog" }]} />
      {waiting > 0 && <Notice tone="warn" className="mb-5" title={`${formatNumber(waiting)}টি লেখা এখনো যাচাই করা হয়নি`}>শুরুর গাইডগুলো নির্ভরযোগ্য সূত্র দেখে লেখা খসড়া। নিজের অভিজ্ঞতার সঙ্গে মিলিয়ে, দরকার হলে ভেটেরিনারিয়ানকে দেখিয়ে তারপর প্রকাশ করুন।</Notice>}
      <SearchBar placeholder="লেখা খুঁজুন" keep={["kind", "status"]} />
      <Panel className="py-1 sm:py-1">
        {rows.length ? (
          <ul>
            {rows.map((row) => (
              <li key={row.id} className="border-b border-line last:border-0">
                <Link to={`/admin/articles/${row.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-3 leading-snug hover:text-leaf-700">
                  <span className="min-w-56 flex-1"><strong className="font-semibold">{row.title_bn}</strong><span className="block text-[0.95rem] text-ink-soft">{row.kind === "guide" ? "গাইড" : "ব্লগ"}{row.topic && `, ${row.topic}`}, {formatDate(row.updated_at)}</span></span>
                  <span className="flex flex-wrap gap-2">{row.kind === "guide" && <Tag tone={row.review_status === "needs_review" ? "warn" : "good"}>{row.review}</Tag>}<PublishTag status={row.status} /></span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <Empty title="কোনো লেখা নেই"><ButtonLink to="/admin/articles/new" variant="outline">লেখা শুরু করুন</ButtonLink></Empty>}
      </Panel>
    </>
  );
}
