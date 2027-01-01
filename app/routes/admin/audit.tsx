import { useSearchParams } from "react-router";
import { AdminPages, Empty, PageHead, Panel, Tag, withQuery } from "~/components/admin/parts";
import { actionLabel } from "~/core/audit-labels";
import { formatDateTime } from "~/core/dates";
import { pageNumber } from "~/core/validation";
import { getApp, requireArea } from "~/server/context.server";
import { listAudit } from "~/server/services/audit.server";
import type { Route } from "./+types/audit";

export const middleware = [requireArea("audit")];

const PAGE_SIZE = 50;

export async function loader({ context, url }: Route.LoaderArgs) {
  const page = pageNumber(url);
  return { ...(await listAudit(getApp(context), page, PAGE_SIZE)), page };
}

export default function Audit({ loaderData: { rows, total, page } }: Route.ComponentProps) {
  const [params] = useSearchParams();
  return (
    <>
      <PageHead title="কাজের রেকর্ড">কে, কখন, কী বদলেছেন। এই তালিকা বদলানো বা মোছা যায় না, দুই বছর পর নিজে থেকে মুছে যায়।</PageHead>
      <Panel className="py-1 sm:py-1">
        {rows.length ? (
          <ul>
            {rows.map((row) => (
              <li key={row.id} className="grid gap-x-6 gap-y-0.5 border-b border-line py-2.5 leading-snug last:border-0 md:grid-cols-[1fr_16rem]">
                <span>{row.action === "login.failed" ? <Tag tone="bad">{actionLabel(row.action)}</Tag> : <strong className="font-semibold">{actionLabel(row.action)}</strong>}{row.entity_type === "order" && row.entity_id && ` ${row.entity_id}`}{row.summary && <span className="block text-ink-soft">{row.summary}</span>}</span>
                <span className="text-[0.95rem] text-ink-soft md:text-right">{row.user_name || "সাইন ইন ছাড়া"}<span className="md:block"><span className="md:hidden">, </span>{formatDateTime(row.created_at)}</span><span className="md:block"><span className="md:hidden">, </span>{row.ip}</span></span>
              </li>
            ))}
          </ul>
        ) : <Empty title="এখনো কোনো রেকর্ড নেই" />}
      </Panel>
      <AdminPages page={page} pageSize={PAGE_SIZE} total={total} href={(next) => withQuery(params, { page: next })} />
    </>
  );
}
