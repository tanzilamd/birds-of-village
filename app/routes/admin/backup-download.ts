import { toDateInput } from "~/core/dates";
import { getAdmin, getApp, requireArea } from "~/server/context.server";
import { exportBackup } from "~/server/services/maintenance.server";
import type { Route } from "./+types/backup-download";

export const middleware = [requireArea("backup")];

export async function loader({ context }: Route.LoaderArgs) {
  const app = getApp(context);
  const backup = await exportBackup(app, getAdmin(context));
  return new Response(JSON.stringify(backup), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="birds-of-village-backup-${toDateInput(app.now)}.json"`, "Cache-Control": "no-store" },
  });
}
