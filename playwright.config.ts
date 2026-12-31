import { defineConfig, devices } from "@playwright/test";
import { parseConfig } from "./src/config";
import * as fs from "fs";

// Runs against the containers: sign-in only behaves like production behind the HTTPS proxy
const { pagesUrl } = parseConfig(fs.readFileSync("cfg.yml", "utf8"), "e2e");

/** Cookies of the customer who bought something before the restart. */
export const SIGNED_IN = ".e2e/signed-in.json";

export default defineConfig({
  testDir: "./tests",
  testMatch: "*.e2e.ts",
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
  // Reason: a test buys something from start to end, and on a busy machine opening a tab can take seconds.
  // Playwright's own limits are 30 and 5 seconds
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: "line",
  use: {
    baseURL: pagesUrl,
    ignoreHTTPSErrors: true, // Caddy signs *.localhost itself
    trace: "retain-on-failure",
  },
  projects: [
    ...Object.entries({
      chromium: "Desktop Chrome",
      firefox: "Desktop Firefox",
      webkit: "Desktop Safari",
    }).map(([name, device]) => ({
      name,
      // What the server sends is the same for every browser, one is enough for that
      testMatch:
        name === "chromium"
          ? /(buying|stripe|search|lighthouse)\.e2e/
          : /buying\.e2e/,
      use: devices[device],
    })),
    // tests/browsers.sh recreates the containers between these two
    {
      name: "before-restart",
      testMatch: "restart.before.e2e.ts",
      use: devices["Desktop Chrome"],
    },
    {
      name: "after-restart",
      testMatch: "restart.after.e2e.ts",
      use: { ...devices["Desktop Chrome"], storageState: SIGNED_IN },
    },
  ],
});
