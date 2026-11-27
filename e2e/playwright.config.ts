import path from "path";
import { defineConfig, devices } from "@playwright/test";
import { BASE_URL, API_BASE_URL, E2E_DATABASE_URL } from "./fixtures/env";

const REPO_ROOT = path.resolve(__dirname, "..");
const API_PORT = new URL(API_BASE_URL).port;
const FRONTEND_PORT = new URL(BASE_URL).port;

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
  // Always write an HTML report (not just on CI) so `npx playwright
  // show-report` works after any local run too; `open: "never"` keeps a
  // passing local run from popping a browser tab unasked.
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never" }], ["github"]]
    : [["list"], ["html", { open: "never" }]],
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
      // Dedicated port + database (`revotask_e2e`, never `revotask_dev`):
      // `reuseExistingServer: true` only ever reuses an instance *this
      // suite itself* already started on this same dedicated port, never
      // whatever the developer has running on the project's normal dev
      // port (5050) for their own manual use — reusing that would mean
      // every run writes Test Boards into the real dev database, as it
      // did before this was isolated.
      command: `.venv/bin/flask run -p ${API_PORT}`,
      cwd: REPO_ROOT,
      url: `${API_BASE_URL}/api/openapi.json`,
      reuseExistingServer: true,
      timeout: 30_000,
      // `CORS_ORIGINS` must also list the e2e frontend's own dedicated
      // origin, or its fetch calls are blocked by the browser's CORS
      // preflight check — `.env`'s own `CORS_ORIGINS` only lists the
      // normal dev frontend's origin (`http://localhost:3000`).
      env: { DATABASE_URL: E2E_DATABASE_URL, CORS_ORIGINS: BASE_URL },
    },
    {
      // Same reasoning on the frontend side, plus `NEXT_PUBLIC_API_BASE_URL`
      // pointed at the dedicated backend port above, overriding whatever
      // `frontend/.env.local` sets for normal dev use (Next.js inlines
      // `NEXT_PUBLIC_*` at dev-server-start time, so this only takes
      // effect for a server this config starts fresh).
      command: `npm run dev -- -p ${FRONTEND_PORT}`,
      cwd: path.resolve(REPO_ROOT, "frontend"),
      url: BASE_URL,
      reuseExistingServer: true,
      timeout: 60_000,
      // `E2E_DIST_DIR` (read by next.config.ts) gives this instance its
      // own `.next-e2e` build directory, since Next.js's dev server
      // refuses a second instance sharing the same `.next` directory
      // even on a different port — this lets it start alongside a
      // developer's own already-running `next dev` on the normal port.
      env: { NEXT_PUBLIC_API_BASE_URL: API_BASE_URL, E2E_DIST_DIR: "1" },
    },
  ],
});
