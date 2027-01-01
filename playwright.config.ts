import { defineConfig } from "@playwright/test";

const PORT = 4180;

/**
 * Browser tests. They build the real website, start it with an empty database of its own in
 * `.wrangler/e2e`, and then work through it like an owner and a customer would. The files depend on
 * each other's results, so they run one after another in the order of their numbers.
 *
 * Set CHROME_PATH to use a browser that is already installed. Otherwise run `npx playwright install chromium` once.
 */
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: ".wrangler/e2e-results",
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  // Later steps need the earlier ones, so there is no point in going on after a failure.
  maxFailures: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "bn-BD",
    timezoneId: "Asia/Dhaka",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    screenshot: "only-on-failure",
    launchOptions: { executablePath: process.env.CHROME_PATH || undefined, args: process.env.CHROME_PATH ? ["--no-sandbox"] : [] },
  },
  webServer: { command: `node scripts/e2e-server.mjs ${PORT}`, url: `http://localhost:${PORT}/api/health`, timeout: 180_000, reuseExistingServer: false, stdout: "ignore", stderr: "pipe" },
});
