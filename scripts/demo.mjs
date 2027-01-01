/**
 * npm run demo         adds a sample shop to the LOCAL database
 * npm run demo:reset   deletes the LOCAL database and pictures, so the next start is empty
 *
 * There is no remote option on purpose: sample data must never reach the real shop.
 */
import { existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { getPlatformProxy } from "wrangler";

const state = process.env.BOV_STATE_DIR ?? ".wrangler/state";

if (process.argv.includes("--reset")) {
  if (existsSync(state)) rmSync(state, { recursive: true, force: true });
  console.log("Local database and pictures deleted.");
  process.exit(0);
}

const vite = await createServer({
  configFile: false, logLevel: "error", appType: "custom", server: { middlewareMode: true, hmr: false, ws: false },
  resolve: { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } }, optimizeDeps: { noDiscovery: true },
});
const proxy = await getPlatformProxy({ persist: { path: `${state}/v3` }, envFiles: [] });
try {
  const [{ Db }, { prepareDatabase }, { addDemoData }] = await Promise.all(["/app/server/db.server.ts", "/app/server/migrate.server.ts", "/scripts/demo-data.ts"].map((path) => vite.ssrLoadModule(path)));
  const db = new Db(proxy.env.DB);
  await prepareDatabase(db);
  console.log(await addDemoData({ env: proxy.env, db, origin: "http://localhost:5173", ip: "local" }));
} finally {
  await proxy.dispose();
  await vite.close();
}
