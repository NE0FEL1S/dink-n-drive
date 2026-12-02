import { defineConfig } from "@playwright/test";
import { loadTestEnv } from "./e2e/support/env";

loadTestEnv();

/**
 * Portfolio screenshots (`npm run screenshots`), never part of the test suite or CI.
 * Seeds tagged demo data, captures phone and desktop screens into docs/screenshots/
 * (WebP, committed) and .screenshots/ (full-size PNG, git-ignored), then deletes the data.
 *
 * Runs against a production build on port 3100 (`npm run build && npx next start -p 3100`)
 * unless E2E_BASE_URL is set.
 */
export default defineConfig({
  testDir: "./e2e/portfolio",
  testMatch: "**/*.capture.ts",
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  workers: 1,
  retries: 0,
  timeout: 4 * 60_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100",
    browserName: "chromium",
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    locale: "en-PH",
    timezoneId: "Asia/Manila",
  },
});
