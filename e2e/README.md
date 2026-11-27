# E2E Test Suite (Playwright)

See `.kiro/specs/playwright-test/` for the full requirements/design/tasks. This file is just "how do I run it."

## One-time setup

1. **Create and migrate a dedicated database** — never run this suite against `revotask_dev` or `revotask_test`; it's isolated on purpose (see `design.md`'s "Running processes" section for why):

   ```bash
   createdb revotask_e2e
   DATABASE_URL="postgresql+psycopg2://localhost/revotask_e2e" .venv/bin/flask db upgrade
   ```

2. **Register the three Test Users** in that database (credentials from the repo root's `.env.test` — ask for a copy if you don't have one):

   ```bash
   DATABASE_URL="postgresql+psycopg2://localhost/revotask_e2e" .venv/bin/flask run -p 5055 &
   curl -X POST http://localhost:5055/api/auth/register -H "Content-Type: application/json" \
     -d '{"name":"e2euser","email":"<TEST_USER_EMAIL>","password":"<TEST_USER_PASSWORD>"}'
   curl -X POST http://localhost:5055/api/auth/register -H "Content-Type: application/json" \
     -d '{"name":"e2emember","email":"<TEST_MEMBER_EMAIL>","password":"<TEST_MEMBER_PASSWORD>"}'
   curl -X POST http://localhost:5055/api/auth/register -H "Content-Type: application/json" \
     -d '{"name":"e2eviewer","email":"<TEST_VIEWER_EMAIL>","password":"<TEST_VIEWER_PASSWORD>"}'
   # stop the temporary server once all three succeed
   ```

3. **Install dependencies and the Chromium browser**:

   ```bash
   npm install
   npx playwright install chromium
   ```

## Running

```bash
npx playwright test            # headless
npx playwright test --headed   # watch it run
npx playwright test --debug    # step through
npx playwright test req03      # just one file (matches by filename substring)
npx playwright show-report     # open the last HTML report
```

`playwright.config.ts` starts the backend and frontend itself, each on its **own dedicated port** (`:5055`/`:3100` by default — not the project's normal `:5050`/`:3000`) against the `revotask_e2e` database set up above, so running this suite never touches whatever you have running for your own manual dev work, or `revotask_dev`/`revotask_test`. `reuseExistingServer: true` only ever reuses an instance *this suite itself* already started on a prior run.

Override the defaults via env vars if needed: `E2E_BASE_URL`, `E2E_API_BASE_URL`, `E2E_DATABASE_URL`.

## Troubleshooting

- **"Missing required .env.test variable"** — the repo root needs a `.env.test` with all six `TEST_*` variables set (see that file's own header comment).
- **A Journey's selectors don't match anything** — this suite relies entirely on `data-testid` attributes in `frontend/`. If a component's markup changed, check `design.md`'s locator table is still accurate for it.
- **One Journey flakes under full suite concurrency, passes alone** — `next dev` is slower under concurrent load than a production build; `retries: 1` already absorbs this. If it's still flaky, try `npx playwright test --workers=2`.
