import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// Browser tests use their own local database, so they never touch the one you try things out in.
const stateFolder = process.env.BOV_STATE_DIR;

export default defineConfig({
  plugins: [cloudflare({ viteEnvironment: { name: "ssr" }, persistState: stateFolder ? { path: stateFolder } : true }), tailwindcss(), reactRouter()],
  resolve: { alias: { "~": fileURLToPath(new URL("./app", import.meta.url)) } },
  // Small files stay separate files. Inlined fonts would be refused by the site's security policy.
  build: { sourcemap: false, assetsInlineLimit: 0 },
  // Finds every library at start, so the first page of `npm run dev` does not have to reload itself.
  optimizeDeps: { entries: ["app/entry.client.tsx", "app/root.tsx", "app/routes/**/*.tsx"] },
});
