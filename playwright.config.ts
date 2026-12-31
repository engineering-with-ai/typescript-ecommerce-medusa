import { defineConfig, devices } from "@playwright/test";
import { parseConfig } from "./src/config";
import * as fs from "fs";

// Runs against the containers: sign-in only behaves like production behind the HTTPS proxy
const { pagesUrl } = parseConfig(fs.readFileSync("cfg.yml", "utf8"), "beta");

export default defineConfig({
  testDir: "./tests",
  testMatch: "*.e2e.ts",
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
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
      testIgnore: "restart.e2e.ts",
      use: devices[device],
    })),
    // Last and alone: it takes the shop down for a moment
    {
      name: "restart",
      testMatch: "restart.e2e.ts",
      use: devices["Desktop Chrome"],
      dependencies: ["chromium", "firefox", "webkit"],
    },
  ],
});
