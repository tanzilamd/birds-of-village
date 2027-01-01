import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { backupPart } from "~/server/services/maintenance.server";
import type { Route } from "./+types/backup-part";

export const middleware = [requireArea("backup")];

export async function loader({ context, url }: Route.LoaderArgs) {
  const part = await backupPart(getApp(context), getAdmin(context), url.searchParams.get("table") ?? "", Number(url.searchParams.get("after")) || 0);
  return part ? Response.json(part, { headers: { "Cache-Control": "no-store" } }) : new Response("Not found", { status: 404 });
}
