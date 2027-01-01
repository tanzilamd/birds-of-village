import { Link } from "react-router";
import { ActionForm, Empty, PageHead, Panel, Tag } from "~/components/admin/parts";
import { Button } from "~/components/ui";
import { formatDateTime } from "~/core/dates";
import { getApp, requireArea } from "~/server/context.server";
import { done } from "~/server/outcome.server";
import { listNotifications, markAllRead } from "~/server/services/notifications.server";
import type { Route } from "./+types/notifications";

export const middleware = [requireArea("dashboard")];

export const loader = async ({ context }: Route.LoaderArgs) => ({ rows: await listNotifications(getApp(context)) });

export async function action({ context }: Route.ActionArgs) {
  await markAllRead(getApp(context));
  return done("সব পড়া হয়েছে।");
}

export default function Notifications({ loaderData: { rows } }: Route.ComponentProps) {
  const unread = rows.some((row) => row.read_at === null);
  return (
    <>
      <PageHead title="নোটিফিকেশন" actions={unread && <ActionForm intent="read" quiet>{({ busy }) => <Button variant="outline" size="sm" disabled={busy}>সব পড়া হয়েছে</Button>}</ActionForm>} />
      <Panel>
        {rows.length ? (
          <ul>
            {rows.map((row) => (
              <li key={row.id} className="border-b border-line last:border-0">
                <Link to={row.link || "/admin/notifications"} className="flex items-start justify-between gap-3 py-3 leading-snug hover:text-leaf-700">
                  <span><span className={row.read_at === null ? "font-semibold" : ""}>{row.title}</span>{row.body && <span className="block whitespace-pre-line text-ink-soft">{row.body}</span>}<span className="block text-[0.92rem] text-ink-faint">{formatDateTime(row.created_at)}</span></span>
                  {row.read_at === null && <Tag tone="warn">নতুন</Tag>}
                </Link>
              </li>
            ))}
          </ul>
        ) : <Empty title="এখনো কোনো নোটিফিকেশন নেই" text="নতুন অর্ডার, পেমেন্ট বা স্টক কমার খবর এখানে আসবে।" />}
      </Panel>
    </>
  );
}
