import { Star } from "lucide-react";
import { Link } from "react-router";
import { ActionForm, Empty, PageHead, Panel, Tabs, Tag } from "~/components/admin/parts";
import { Button, cx } from "~/components/ui";
import { formatDate } from "~/core/dates";
import { formatNumber } from "~/core/digits";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { done, unknownAction } from "~/server/outcome.server";
import { adminBadges } from "~/server/services/reports.server";
import { listAdminReviews, setReviewStatus } from "~/server/services/reviews.server";
import type { Route } from "./+types/reviews";

export const middleware = [requireArea("content")];

export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const status = ["pending", "approved", "rejected"].find((item) => item === url.searchParams.get("status")) ?? "";
  const [rows, badges] = await Promise.all([listAdminReviews(app, status), adminBadges(app)]);
  return { rows, status, waiting: badges.reviews };
}

export async function action({ context, request }: Route.ActionArgs) {
  const form = await request.formData();
  const status = form.get("status");
  const id = Number(form.get("id"));
  if ((status !== "approved" && status !== "rejected") || !Number.isInteger(id)) return unknownAction();
  await setReviewStatus(getApp(context), getAdmin(context), id, status);
  return done(status === "approved" ? "মতামতটি এখন ওয়েবসাইটে দেখা যাবে।" : "মতামতটি লুকানো হয়েছে।");
}

export default function Reviews({ loaderData: { rows, status, waiting } }: Route.ComponentProps) {
  return (
    <>
      <PageHead title="ক্রেতার মতামত">শুধু যাঁরা পণ্য হাতে পেয়েছেন তাঁরাই লিখতে পারেন। আপনি প্রকাশ না করা পর্যন্ত কেউ দেখবে না।</PageHead>
      <Tabs label="মতামতের অবস্থা" items={[{ to: "?", label: "সব", active: status === "" }, { to: "?status=pending", label: "দেখা বাকি", count: waiting, active: status === "pending" }, { to: "?status=approved", label: "প্রকাশিত", active: status === "approved" }, { to: "?status=rejected", label: "লুকানো", active: status === "rejected" }]} />
      <Panel className="py-1 sm:py-1">
        {rows.length ? (
          <ul>
            {rows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line py-4 last:border-0">
                <div className="min-w-60 flex-1">
                  <p className="flex items-center gap-1" aria-label={`${formatNumber(row.rating)} তারা`}>{[1, 2, 3, 4, 5].map((star) => <Star key={star} size={17} className={cx(star <= row.rating ? "fill-millet-500 text-millet-600" : "text-line")} aria-hidden />)}<strong className="ml-2 font-semibold">{row.product_name}</strong></p>
                  {row.body ? <p className="mt-1">{row.body}</p> : <p className="mt-1 text-ink-faint">শুধু তারা দিয়েছেন, কিছু লেখেননি</p>}
                  <p className="mt-1 text-[0.95rem] text-ink-soft">{row.customer_name}, <Link to={`/admin/orders/${row.order_no}`} className="text-leaf-700 underline underline-offset-4">{row.order_no}</Link>, {formatDate(row.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {row.status === "approved" ? <Tag tone="good">প্রকাশিত</Tag> : row.status === "rejected" ? <Tag>লুকানো</Tag> : <Tag tone="warn">দেখা বাকি</Tag>}
                  <ActionForm intent="status" fields={{ id: row.id }} className="flex gap-2">{({ busy }) => <>{row.status !== "approved" && <Button name="status" value="approved" size="sm" disabled={busy}>প্রকাশ করুন</Button>}{row.status !== "rejected" && <Button name="status" value="rejected" variant="outline" size="sm" disabled={busy}>লুকান</Button>}</>}</ActionForm>
                </div>
              </li>
            ))}
          </ul>
        ) : <Empty title="এখানে কোনো মতামত নেই" text="ডেলিভারি সম্পন্ন হলে কাস্টমার নিজের অর্ডারের পাতা থেকে মতামত দিতে পারবেন।" />}
      </Panel>
    </>
  );
}
