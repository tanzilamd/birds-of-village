/** npm run templates   writes templates/*.csv from the same column list the import uses, so they never drift apart. */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false, logLevel: "error", appType: "custom", server: { middlewareMode: true, hmr: false, ws: false },
  resolve: { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } }, optimizeDeps: { noDiscovery: true },
});
try {
  const [{ toCsv }, { IMPORT_COLUMNS, SAMPLE_ROWS }] = await Promise.all(["/app/core/csv.ts", "/app/core/import-columns.ts"].map((path) => vite.ssrLoadModule(path)));
  writeFileSync("templates/products-empty.csv", toCsv([...IMPORT_COLUMNS], []));
  writeFileSync("templates/products-SAMPLE.csv", toCsv([...IMPORT_COLUMNS], SAMPLE_ROWS));
  console.log("Written: templates/products-empty.csv, templates/products-SAMPLE.csv");
} finally {
  await vite.close();
}
