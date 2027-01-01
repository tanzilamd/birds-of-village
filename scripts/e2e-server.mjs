/**
 * Starts the production build for the browser tests, with an empty database of its own.
 * Your normal local database in .wrangler/state is never touched.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

const port = process.argv[2] ?? "4180";
const state = ".wrangler/e2e";
const env = { ...process.env, BOV_STATE_DIR: state };

rmSync(state, { recursive: true, force: true });
mkdirSync(state, { recursive: true });

const build = spawnSync("npx", ["react-router", "build"], { env, stdio: ["ignore", "ignore", "inherit"], shell: process.platform === "win32" });
if (build.status !== 0) process.exit(build.status ?? 1);

// Only the local preview reads this file. `wrangler deploy` never uploads it.
writeFileSync("build/server/.dev.vars", "ADMIN_SETUP_TOKEN=e2e-setup-token-0123456789\n");

const server = spawn("npx", ["vite", "preview", "--port", port, "--strictPort", "--bypass-lock"], { env, stdio: "inherit", shell: process.platform === "win32" });
const stop = () => server.kill("SIGTERM");
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
server.on("exit", (code) => process.exit(code ?? 0));
