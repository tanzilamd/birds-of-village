import { toCsv } from "~/core/csv";
import { IMPORT_COLUMNS, SAMPLE_ROWS } from "~/core/import-columns";
import { requireArea } from "~/server/context.server";
import { csvFile } from "~/server/http.server";
import type { Route } from "./+types/products-template";

export const middleware = [requireArea("catalog")];

export function loader({ url }: Route.LoaderArgs) {
  const sample = url.searchParams.get("kind") === "sample";
  return csvFile(toCsv([...IMPORT_COLUMNS], sample ? SAMPLE_ROWS : []), sample ? "products-SAMPLE.csv" : "products-empty.csv");
}
