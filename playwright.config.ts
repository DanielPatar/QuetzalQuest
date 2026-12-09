import { defineConfig, devices } from "@playwright/test";

/**
 * E2E runs against `next start` + test doubles of Supabase Auth and Gemini + embedded Postgres
 * (tests/e2e/support/stack.ts). Build first with the E2E public env: `npm run test:e2e`.
 * Uses the locally installed Google Chrome (channel "chrome").
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", channel: "chrome", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1280, height: 800 } }, testIgnore: /responsive\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" }, testMatch: /responsive\.spec\.ts/ },
  ],
  webServer: {
    command: "node tests/e2e/support/stack.ts",
    url: "http://localhost:3100/api/health",
    timeout: 120_000,
    reuseExistingServer: false,
    stdout: "pipe",
    stderr: "pipe",
  },
});
