import { Check, ChevronRight, HandCoins, PackageX, PhoneCall, Star, Truck } from "lucide-react";
import { Link } from "react-router";
import { DayChart } from "~/components/admin/day-chart";
import { linkStyle, PageHead, Panel, Tag } from "~/components/admin/parts";
import { cx } from "~/components/ui";
import { formatDateTime } from "~/core/dates";
import { formatNumber, formatTaka } from "~/core/digits";
import { ORDER_STATUSES, STATUS_LABEL } from "~/core/order-status";
import { can } from "~/core/permissions";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { actionLabel } from "~/core/audit-labels";
import { getDashboard, PERIODS, recentActivity, setupSteps } from "~/server/services/reports.server";
import type { Route } from "./+types/dashboard";

export const middleware = [requireArea("dashboard")];

export async function loader({ context, url }: Route.LoaderArgs) {
  const app = getApp(context);
  const { role, name } = getAdmin(context);
  const period = PERIODS.find((item) => item.id === url.searchParams.get("period"))?.id ?? "7d";
  const [report, steps, activity] = await Promise.all([getDashboard(app, period), setupSteps(app), can(role, "audit") ? recentActivity(app) : []]);
  return {
    name, period, periods: PERIODS, report, activity,
    steps: can(role, "settings") && steps.some((step) => !step.done) ? steps : [],
    may: { payments: can(role, "payments"), content: can(role, "content"), catalog: can(role, "catalog"), money: can(role, "payments") },
  };
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const { name, period, periods, report, steps, activity, may } = loaderData;
  const { byStatus, stock } = report;
  const toCall = byStatus.new + byStatus.pending;
  const toSend = byStatus.confirmed + byStatus.processing;
  const jobs = [
    { count: toCall, to: byStatus.new ? "/admin/orders?status=new" : "/admin/orders?status=pending", icon: PhoneCall, text: "অর্ডার নিশ্চিত করা বাকি" },
    { count: may.payments ? report.paymentsToCheck : 0, to: "/admin/payments", icon: HandCoins, text: "পেমেন্ট মিলিয়ে দেখা বাকি" },
    { count: toSend, to: byStatus.confirmed ? "/admin/orders?status=confirmed" : "/admin/orders?status=processing", icon: Truck, text: "পার্সেল পাঠানো বাকি" },
    { count: stock.low + stock.out, to: "/admin/inventory?filter=low", icon: PackageX, text: "পণ্যের স্টক কম বা শেষ" },
    { count: may.content ? report.reviewsToCheck : 0, to: "/admin/reviews", icon: Star, text: "মতামত দেখা বাকি" },
  ].filter((job) => job.count > 0);
  const label = periods.find((item) => item.id === period)!.label;

  return (
    <>
      <PageHead title={`আসসালামু আলাইকুম, ${name}`} />

      {steps.length > 0 && <SetupList steps={steps} />}

      <Panel title="এখন যা করতে হবে" className="mb-5">
        {jobs.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {jobs.map(({ count, to, icon: Icon, text }) => (
              <li key={to}>
                <Link to={to} className="flex min-h-14 items-center gap-3 rounded-control bg-husk-100 px-3.5 py-2 hover:bg-husk-200">
                  <Icon size={22} className="shrink-0 text-leaf-700" aria-hidden /><span className="flex-1 leading-snug"><strong className="text-xl font-semibold">{formatNumber(count)}</strong>টি {text}</span><ChevronRight size={19} className="text-ink-soft" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="flex items-center gap-2 text-ink-soft"><Check size={20} className="text-leaf-700" aria-hidden />সব কাজ শেষ। নতুন অর্ডার এলে এখানে দেখা যাবে।</p>}
      </Panel>

      <Panel className="mb-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">বেচাকেনা</h2>
          <nav className="flex rounded-control bg-leaf-50 p-1" aria-label="সময়">
            {periods.map((item) => <Link key={item.id} to={`?period=${item.id}`} preventScrollReset aria-current={item.id === period ? "true" : undefined} className={cx("rounded-[7px] px-3 py-1.5 leading-tight", item.id === period ? "bg-white font-semibold text-leaf-900" : "text-ink-soft hover:text-ink")}>{item.label}</Link>)}
          </nav>
        </div>
        <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          <Figure label={`বিক্রি, ${label}`} value={formatTaka(report.delivered.sales)} note={`ডেলিভারি হওয়া ${formatNumber(report.delivered.count)}টি অর্ডারের পণ্যের দাম। ডেলিভারি চার্জ ${formatTaka(report.delivered.delivery)} আলাদা।`} />
          <Figure label={`নতুন অর্ডার, ${label}`} value={`${formatNumber(report.placed.count)}টি`} note={`মোট মূল্য ${formatTaka(report.placed.value)}। এর মধ্যে বাতিলও থাকতে পারে।`} />
          <Figure label="পথে আছে, এই মুহূর্তে" value={formatTaka(report.onTheWay.value)} note={`নিশ্চিত, প্রস্তুত বা পাঠানো ${formatNumber(report.onTheWay.count)}টি অর্ডারের মোট।`} />
          <Figure label={`বাতিল ও ফেরত, ${label}`} value={`${formatNumber(report.closedBadly.cancelled + report.closedBadly.returned)}টি`} note={`বাতিল ${formatNumber(report.closedBadly.cancelled)}টি, ফেরত ${formatNumber(report.closedBadly.returned)}টি। বিক্রিতে ধরা হয়নি।`} />
        </dl>
        <div className="mt-7 grid gap-x-10 gap-y-7 border-t border-line pt-5 lg:grid-cols-2">
          <DayChart title="প্রতিদিনের বিক্রি" note="শেষ ১৪ দিন, ডেলিভারির তারিখ ধরে।" points={report.series.map(({ day, sales }) => ({ day, value: sales }))} format={formatTaka} />
          <DayChart title="প্রতিদিনের নতুন অর্ডার" note="শেষ ১৪ দিন, অর্ডারের তারিখ ধরে।" points={report.series.map(({ day, orders }) => ({ day, value: orders }))} format={(value) => `${formatNumber(value)}টি`} />
        </div>
      </Panel>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="কোন ধাপে কত অর্ডার" actions={<Link to="/admin/orders" className={linkStyle}>সব অর্ডার</Link>}>
          <ul className="grid grid-cols-2 gap-x-6">
            {ORDER_STATUSES.map((status) => (
              <li key={status} className="border-b border-line"><Link to={`/admin/orders?status=${status}`} className="flex min-h-11 items-center justify-between gap-2 hover:text-leaf-700"><span>{STATUS_LABEL.bn[status]}</span><strong className="font-semibold tabular-nums">{formatNumber(byStatus[status])}</strong></Link></li>
            ))}
          </ul>
        </Panel>

        <Panel title="স্টক কম বা শেষ" actions={<Link to="/admin/inventory?filter=low" className={linkStyle}>সব দেখুন</Link>}>
          {stock.items.length ? (
            <ul>
              {stock.items.map((item) => (
                <li key={item.variant_id} className="flex min-h-11 items-center justify-between gap-3 border-b border-line py-1.5 leading-snug last:border-0">
                  <span>{item.name}{item.label && <span className="text-ink-soft">, {item.label}</span>}</span>{item.stock_qty ? <Tag tone="warn">{formatNumber(item.stock_qty)}টি আছে</Tag> : <Tag tone="bad">শেষ</Tag>}
                </li>
              ))}
            </ul>
          ) : <p className="text-ink-soft">সব পণ্যের স্টক ঠিক আছে।</p>}
        </Panel>

        <Panel title={`বেশি বিক্রি, ${label}`}>
          {report.topProducts.length ? (
            <ol>
              {report.topProducts.map((item) => <li key={`${item.product_id}-${item.name}`} className="flex min-h-11 items-center justify-between gap-3 border-b border-line py-1.5 leading-snug last:border-0"><span>{item.product_id && may.catalog ? <Link to={`/admin/products/${item.product_id}`} className="hover:text-leaf-700">{item.name}</Link> : item.name}</span><span className="shrink-0 text-right"><strong className="font-semibold">{formatNumber(item.qty)}টি</strong><span className="block text-[0.92rem] text-ink-soft">{formatTaka(item.sales)}</span></span></li>)}
            </ol>
          ) : <p className="text-ink-soft">এই সময়ে কোনো ডেলিভারি সম্পন্ন হয়নি।</p>}
        </Panel>

        {activity.length > 0 && (
          <Panel title="সাম্প্রতিক কাজ" actions={<Link to="/admin/audit" className={linkStyle}>পুরো রেকর্ড</Link>}>
            <ul>
              {activity.map((row) => <li key={row.id} className="border-b border-line py-2 leading-snug last:border-0">{actionLabel(row.action)}{row.summary && <span className="text-ink-soft">: {row.summary}</span>}<span className="block text-[0.92rem] text-ink-faint">{row.user_name || "সিস্টেম"}, {formatDateTime(row.created_at)}</span></li>)}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}

const Figure = ({ label, value, note }: { label: string; value: string; note: string }) => (
  <div><dt className="text-ink-soft">{label}</dt><dd><span className="block text-[1.9rem] leading-tight font-semibold">{value}</span><span className="mt-1 block text-[0.92rem] leading-snug text-ink-soft">{note}</span></dd></div>
);

function SetupList({ steps }: { steps: Route.ComponentProps["loaderData"]["steps"] }) {
  const finished = steps.filter((step) => step.done).length;
  const blocking = steps.some((step) => step.required && !step.done);
  return (
    <section className="mb-5 rounded-tile bg-leaf-900 p-4 text-white sm:p-5">
      <h2 className="text-lg font-semibold">{blocking ? "দোকান খোলার আগে যা যা বাকি" : "আরও একটু গুছিয়ে নিন"}</h2>
      <p className="text-leaf-200">{formatNumber(steps.length)}টির মধ্যে {formatNumber(finished)}টি শেষ</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {steps.map((step) => (
          <li key={step.id} className={step.done ? "max-sm:hidden" : ""}>
            {step.done ? (
              <p className="flex min-h-11 items-center gap-3 px-3 py-2 text-leaf-200"><Check size={20} className="shrink-0" aria-hidden /><span className="sr-only">হয়ে গেছে: </span>{step.title}</p>
            ) : (
              <Link to={step.href} className="flex h-full items-center gap-3 rounded-control bg-white/10 px-3 py-2.5 leading-snug hover:bg-white/20"><span className="flex-1"><span className="font-semibold">{step.title}</span>{!step.required && <span className="text-leaf-200"> (ঐচ্ছিক)</span>}<span className="block text-[0.95rem] text-leaf-200">{step.help}</span></span><ChevronRight size={19} className="shrink-0" aria-hidden /></Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
