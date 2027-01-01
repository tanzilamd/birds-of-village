import type { Config } from "@react-router/dev/config";

export default {
  // Every page is rendered on the server first: fast first paint on slow phones and good search results.
  ssr: true,
  // The route list ships as one small static file, so links need no extra request to the Worker.
  routeDiscovery: { mode: "initial" },
} satisfies Config;
