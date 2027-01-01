import { toDateInput } from "~/core/dates";
import { getApp, requireArea } from "~/server/context.server";
import { csvFile } from "~/server/http.server";
import { exportProducts } from "~/server/services/import.server";
import type { Route } from "./+types/products-export";

export const middleware = [requireArea("catalog")];

export async function loader({ context }: Route.LoaderArgs) {
  const app = getApp(context);
  return csvFile(await exportProducts(app), `products-${toDateInput(app.now)}.csv`);
}
