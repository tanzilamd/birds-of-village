import { getApp } from "~/server/context.server";
import { MIGRATIONS } from "~/server/migrate.server";
import type { Route } from "./+types/health";

/** For checking a new deployment. It says whether things work, never any secret or business figure. */
export async function loader({ context }: Route.LoaderArgs) {
  const app = getApp(context);
  let database = false;
  try {
    database = (await app.db.count("SELECT COUNT(*) AS n FROM d1_migrations")) >= MIGRATIONS.length;
  } catch {
    database = false;
  }
  return Response.json({ ok: database, database, pictures: app.env.MEDIA ? "r2" : "database", environment: app.env.APP_ENV ?? "unknown" }, { status: database ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
