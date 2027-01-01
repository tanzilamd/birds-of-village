import { isRouteErrorResponse, Link, Outlet, redirect, useRouteError } from "react-router";
import { AdminShell } from "~/components/admin/shell";
import { NestPot } from "~/components/art/birds";
import { buttonClass } from "~/components/ui";
import { adminContext, getAdmin, getApp } from "~/server/context.server";
import { readSession, setupState } from "~/server/services/auth.server";
import { adminBadges } from "~/server/services/reports.server";
import { getSettings } from "~/server/services/settings.server";
import type { Route } from "./+types/layout";

/**
 * The one gate in front of the whole dashboard. It runs before every loader and every action of every
 * page below it, for normal visits and for background requests alike. Each page then adds its own
 * `requireArea(...)` check for the user's role.
 */
export const middleware: Route.MiddlewareFunction[] = [
  async ({ context, request, url }) => {
    const app = getApp(context);
    const session = await readSession(app, request);
    if (!session) {
      if ((await setupState(app)) !== "done") throw redirect("/admin/setup");
      const next = request.method === "GET" && url.pathname !== "/admin" ? `?next=${encodeURIComponent(url.pathname + url.search)}` : "";
      throw redirect(`/admin/login${next}`);
    }
    context.set(adminContext, session);
  },
];

export async function loader({ context }: Route.LoaderArgs) {
  const app = getApp(context);
  const user = getAdmin(context);
  const [badges, settings] = await Promise.all([adminBadges(app), getSettings(app.db)]);
  return { user: { name: user.name, role: user.role }, badges, shopName: settings.store.name };
}

export const meta = ({ loaderData }: Route.MetaArgs) => [{ title: `ব্যবস্থাপনা | ${loaderData?.shopName ?? "Birds of Village"}` }, { name: "robots", content: "noindex, nofollow" }];

export default function AdminLayout({ loaderData }: Route.ComponentProps) {
  return <AdminShell user={loaderData.user} badges={loaderData.badges} shopName={loaderData.shopName}><Outlet /></AdminShell>;
}

export function ErrorBoundary() {
  const error = useRouteError();
  const status = isRouteErrorResponse(error) ? error.status : 500;
  const text = status === 403 && isRouteErrorResponse(error) ? String(error.data) : status === 404 ? "এই পাতাটি নেই। হয়তো মুছে ফেলা হয়েছে।" : "পাতাটি খোলা যায়নি। একটু পরে আবার চেষ্টা করুন।";
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-4 bg-[#f5f8f6] p-6 text-center">
      <title>{text}</title>
      <NestPot tone="leaf" className="w-36" />
      <h1 className="text-2xl font-semibold">{text}</h1>
      <Link to="/admin" className={buttonClass("primary")}>ড্যাশবোর্ডে যান</Link>
    </main>
  );
}
