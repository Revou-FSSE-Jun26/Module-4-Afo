import path from "path";
import { defineConfig, devices } from "@playwright/test";
import { BASE_URL, API_BASE_URL } from "./fixtures/env";

const REPO_ROOT = path.resolve(__dirname, "..");

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // `next dev` (Turbopack) is noticeably slower than a production build
  // under concurrent load — several workers hitting it at once can push
  // a single action past the default 30s test timeout on a slower
  // machine, independent of any real regression. One retry absorbs that
  // dev-server-specific slowness without masking a genuine failure,
  // which would still fail again on retry; `timeout` gives a bit more
  // headroom before that retry is even needed.
  retries: 1,
  timeout: 45_000,
  reporter: process.env.CI ? [["html"], ["github"]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: ".venv/bin/flask run -p 5050",
      cwd: REPO_ROOT,
      url: `${API_BASE_URL}/api/openapi.json`,
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: "npm run dev",
      cwd: path.resolve(REPO_ROOT, "frontend"),
      url: BASE_URL,
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});
