import { defineConfig } from "@playwright/test";

/**
 * Smoke tests against a running server (npm run build && npm start, or npm run dev).
 * Uses the locally installed Chrome by default: PW_CHANNEL=chromium to use Playwright's own.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: process.env.PW_CHANNEL ?? "chrome",
    trace: "off",
  },
});
