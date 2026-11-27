# Design Document: Playwright E2E Test Suite

## Overview

This document describes the technical design of the E2E test suite defined by `playwright-test/requirements.md` (Requirements 1-18). It is a standalone Playwright project, independent of both `task-management-frontend`'s own Jest/RTL test suite and `task-management-backend`'s Pytest suite, that drives a real Chromium browser against the real Next.js dev server and the real Flask API — no mocking at any layer.

The suite lives at the **repository root**, as `e2e/`, as a sibling of `frontend/` and `app/` rather than inside `frontend/`. Two reasons: `.env.test` already lives at the repo root (it names both frontend-only and shared concerns), and the suite's own setup step (Requirement 1.5) talks to the backend directly, so it is not solely a frontend concern. `e2e/` gets its own `package.json` with `@playwright/test` as its only dependency, so adding or upgrading Playwright never touches `frontend/package.json` or its lockfile.

Per user decision, locators are built primarily on **`data-testid`** rather than accessible selectors (`getByRole`/`getByLabel`) — see "Components and Interfaces" below for the full naming convention and the per-component attribute list this implies for `frontend/`.

## Architecture

### Project layout

```
e2e/
  package.json
  tsconfig.json
  playwright.config.ts
  fixtures/
    env.ts               # loads .env.test, assertEnv(), BASE_URL/API_BASE_URL, the three Test Users' credentials
    auth.ts            # Requirement 1 — the Journey Fixture
    testData.ts         # unique-name/email generators
    apiSetup.ts          # direct-API precondition helpers (Board/Column/Card/Label/Membership)
  support/
    files/
      sample-attachment.txt   # fixture file for Requirement 16
  tests/
    req02-board-rename-delete.spec.ts
    req03-card-assignee.spec.ts
    req04-board-filtering.spec.ts
    req05-notifications-member-to-owner.spec.ts
    req06-notifications-owner-to-member.spec.ts
    req07-card-move-persistence.spec.ts
    req08-viewer-rbac.spec.ts
    req09-logout-route-protection.spec.ts
    req10-registration-first-login.spec.ts
    req11-comment-add-delete.spec.ts
    req12-column-management.spec.ts
    req13-label-management.spec.ts
    req14-board-membership.spec.ts
    req15-global-search.spec.ts
    req16-attachment-management.spec.ts
    req17-profile-my-tasks.spec.ts
```

One spec file per Journey Requirement (2-17), named `reqNN-<slug>`, so a failing file maps straight back to the Requirement it covers — the traceability this spec's Introduction promises stays mechanical, not just documented. Requirement 1 (AUTH) and Requirement 18 (Test Execution and Isolation) have no file of their own: 1 is the `fixtures/auth.ts` Journey Fixture every other file imports, and 18 is enforced by `playwright.config.ts` and the conventions below rather than asserted by a test. (There is no `req17-due-date-reminder.spec.ts`: Due Date Reminder was dropped from requirements.md V7 as unimplemented in both the backend and frontend.)

### Running processes, on dedicated ports and a dedicated database

Three processes must be up for any test to run: the backend (Flask) and the frontend (Next.js), both talking to each other via `CORS_ORIGINS`/`NEXT_PUBLIC_API_BASE_URL`, plus the database they share. **Both run on their own dedicated ports — `:5055` and `:3100`, never the project's normal dev ports `:5050`/`:3000` — against a dedicated `revotask_e2e` database, never `revotask_dev`.**

This was not the original design and was corrected after an early real run: with `reuseExistingServer: true` pointed at the *normal* dev ports, Playwright simply reused whatever the developer already had running for their own manual use — meaning every Journey's Test Boards were written straight into `revotask_dev`, the developer's real working database, which is exactly what happened and had to be cleaned up (67 Boards deleted) once noticed. Dedicated ports mean `reuseExistingServer: true` now only ever reuses an instance *this suite itself* started on a prior run, never the developer's own session, regardless of what's running on the normal ports:

```ts
webServer: [
  {
    command: `.venv/bin/flask run -p ${API_PORT}`, // 5055, derived from API_BASE_URL
    cwd: "..",
    url: `${API_BASE_URL}/api/openapi.json`,
    reuseExistingServer: true,
    env: { DATABASE_URL: E2E_DATABASE_URL, CORS_ORIGINS: BASE_URL },
  },
  {
    command: `npm run dev -- -p ${FRONTEND_PORT}`, // 3100, derived from BASE_URL
    cwd: "../frontend",
    url: BASE_URL,
    reuseExistingServer: true,
    env: { NEXT_PUBLIC_API_BASE_URL: API_BASE_URL, E2E_DIST_DIR: "1" },
  },
],
```

Two things this isolation needed beyond just picking different ports/env values, both discovered by actually running it:
- **CORS**: the backend's `CORS_ORIGINS` (from `.env`) only lists the normal dev frontend's origin (`http://localhost:3000`); the `env` override above adds the e2e frontend's own origin, or its `fetch` calls are blocked by the browser's CORS preflight check.
- **Next.js's dev-server lock**: `next dev` refuses to start a second instance from the same `.next` build directory even on a different port ("Another next dev server is already running"). `frontend/next.config.ts` reads `E2E_DIST_DIR` and uses a separate `.next-e2e` directory when it's set, so the e2e frontend can start alongside a developer's own already-running `next dev` instead of requiring them to stop it.

There is no dedicated `/api/health` route; `GET /api/openapi.json` (`app/blueprints/docs/routes.py`) is used instead — it's public (no token required, per that blueprint's own doc comment) and cheap, so it doubles as a liveness check without needing a new backend route.

`revotask_e2e` is created and migrated the same way `revotask_dev`/`revotask_test` are (`flask db upgrade` with `DATABASE_URL` pointed at it), and needs the same three Test Users registered in it as `revotask_dev` does (see `.env.test`'s own header comment) — it is a separate database, not merely a separate schema, so none of that setup is shared with either of the other two.

### Configuration and environment variables

| Variable | Source | Default | Used by |
|---|---|---|---|
| `E2E_BASE_URL` | env | `http://localhost:3100` | `playwright.config.ts`'s `use.baseURL`; also the frontend's dedicated port and `CORS_ORIGINS` value |
| `E2E_API_BASE_URL` | env | `http://localhost:5055` | `fixtures/apiSetup.ts`'s `APIRequestContext`; also the backend's dedicated port |
| `E2E_DATABASE_URL` | env | `postgresql+psycopg2://localhost/revotask_e2e` | the backend `webServer` entry's `DATABASE_URL` override |
| `TEST_USER_EMAIL` / `TEST_USER_PASSWORD` | `.env.test` | — | `fixtures/env.ts` (Owner Test User) |
| `TEST_MEMBER_EMAIL` / `TEST_MEMBER_PASSWORD` | `.env.test` | — | `fixtures/env.ts` (Member Test User) |
| `TEST_VIEWER_EMAIL` / `TEST_VIEWER_PASSWORD` | `.env.test` | — | `fixtures/env.ts` (Viewer Test User) |

`playwright.config.ts` loads `.env.test` from the repo root (`dotenv.config({ path: "../.env.test" })`) before anything else runs, and a small `assertEnv()` helper (Requirement 1.5) throws a named-variable error for any of the six missing before `webServer` even starts.

### Test data strategy: API setup, UI verification

Every Journey needs preconditions a Requirement's Acceptance Criteria don't actually test — Requirement 4 (Board Filtering) needs four Cards with specific shapes before a single filter click happens; Requirement 15 (Global Search) needs a Comment with searchable text that exists only so the search for it can be asserted. Building all of that by clicking through the UI would make each spec file slow and would let an unrelated bug (say, a broken "Add card" button) fail a test about something else entirely.

**Rule:** any state a Journey needs but whose creation path is not itself named in that Journey's Acceptance Criteria is created via a direct, authenticated call to the backend API (`fixtures/apiSetup.ts`, using Playwright's `request` fixture / `APIRequestContext` — `POST /api/auth/login` for a token, then `POST /api/boards`, `.../columns`, `.../cards`, `.../labels`, `.../members` as needed). The one action each Requirement's Acceptance Criteria actually describes — the rename, the delete, the move, the filter click, the assign, the comment submit, the search query, the upload, the invite — is always driven through the browser, never the API. For example, Requirement 4's Test Board and its four Cards are created via `apiSetup.ts`; the filter clicks and the resulting visible-Card assertions happen entirely through `page`. Requirement 2 is the one exception by nature: creating the Test Board is itself the first thing Requirement 2.1 asserts, so that one creation does go through the UI.

This keeps each spec file's `test.step`s legible as "given this state (API), when I do X (browser), then Y (browser assertion)" — close to the Requirement's own WHEN/THEN structure — and keeps a failure's cause unambiguous.

### Cleanup

Journeys are not required to delete what they create (Requirement 18.2 only requires uniqueness, not teardown), but each spec file adds a best-effort `test.afterEach` that deletes its own Test Board via the API if it still exists, swallowing a 404 — keeping the shared test database from growing unbounded across CI runs without making any test depend on that cleanup succeeding.

## Components and Interfaces

### `fixtures/env.ts` — environment loading and validation

Loads `.env.test` from the repo root (via `dotenv`) and calls `assertEnv()` at module load time, so the very first `import` of this module — `playwright.config.ts`'s own, since it needs `BASE_URL`/`API_BASE_URL` — fails fast before `webServer` starts (Requirement 1.5, Correctness Property 5). Exports `BASE_URL`, `API_BASE_URL`, and the three Test Users' `TestUserCredentials` (`OWNER_CREDENTIALS`/`MEMBER_CREDENTIALS`/`VIEWER_CREDENTIALS`), so every other file that needs an env-derived value imports it from here rather than reading `process.env` itself. Not called out as its own file in this spec's Architecture overview originally; added during implementation as the natural home for logic the Overview already attributed to "`playwright.config.ts`" and "`fixtures/auth.ts`" without naming which file actually owns it.

### `fixtures/auth.ts` — the AUTH Precondition (Requirement 1)

Extends Playwright's `test` with three fixtures — `ownerPage`, `memberPage`, `viewerPage` — each backed by its own `browser.newContext()` + `page`, so authenticated sessions never share storage:

```ts
export const test = base.extend<{ ownerPage: Page; memberPage: Page; viewerPage: Page }>({
  ownerPage: async ({ browser }, use) => use(await loginAs(browser, OWNER_CREDENTIALS)),
  memberPage: async ({ browser }, use) => use(await loginAs(browser, MEMBER_CREDENTIALS)),
  viewerPage: async ({ browser }, use) => use(await loginAs(browser, VIEWER_CREDENTIALS)),
});
```

`loginAs(browser, credentials): Promise<Page>` is the literal AUTH Precondition: new context → `page.goto("/login")` → fill email/password → submit → `expect(page).toHaveURL("/")` (the Board Dashboard, per the `/boards` → `/` redirect already shipped). It always drives the real login form (never a `storageState`/localStorage shortcut), per Requirement 1.1's literal wording — every Journey therefore also incidentally re-verifies login on every run.

A single-actor Journey (Requirements 2, 3, 4, 7, 9-17) declares only `ownerPage` and never pays for a second context; a multi-actor Journey (Requirements 5, 6, 8) declares two and gets two independent, already-authenticated `page`s with no manual context juggling in the test body itself.

This file also exposes a fourth fixture, `cleanupBoard: (board: TestBoard, token: string) => void` (added during Phase 3 implementation; the "Cleanup" section above only described the behavior, not which file owns it). A Journey calls it once, right after creating its own Test Board via `apiSetup.ts`; the fixture collects every call in a registry and, in its own teardown (which Playwright always runs, pass or fail), calls `deleteBoard` for each one via the `request` fixture, swallowing any error. Centralizing it here — rather than a `test.afterEach` repeated in all fourteen Journeys that create a Board via the API — means a Journey's only obligation is the one-line `cleanupBoard(board, token)` call.

```ts
cleanupBoard: async ({ request }, use) => {
  const registry: Array<{ board: TestBoard; token: string }> = [];
  await use((board, token) => registry.push({ board, token }));
  for (const { board, token } of registry) {
    await deleteBoard(request, token, board).catch(() => {});
  }
},
```

### `fixtures/testData.ts` — unique fixture data

- `uniqueName(prefix: string): string` — e.g. `` `${prefix} ${Date.now()}-${crypto.randomUUID().slice(0, 8)}` ``, used for every Test Board/Column/Card/Label name.
- `uniqueEmail(): string` — same scheme, used only by Requirement 10's Newly Registered Test User.

### `fixtures/apiSetup.ts` — API-driven preconditions

One function per precondition a Journey needs but doesn't itself test (see "Test data strategy" above), each taking an `APIRequestContext` plus a Test User's credentials and returning the created resource's id/shape (see "Data Models" below): `apiLogin`, `createTestBoard`, `createColumn`, `createCard`, `createLabel`, `assignLabel`, `inviteMember`, `assignCard`, `addComment`, `deleteBoard`. These call the same REST endpoints the frontend itself calls (`POST /api/auth/login`, `/api/boards`, `/api/boards/<id>/columns`, etc.) — no backend-internal/DB-direct shortcuts, so a precondition step exercises a real, currently-passing API contract rather than a fixture-only code path.

### Locator strategy: `data-testid` as the primary convention

**Convention:** `kebab-case`, scoped as `{domain}-{element}` for a page-singleton element, or `{domain}-{element}-{entityId}` whenever the element repeats once per Board/Column/Card/Label/Comment/Attachment/Notification instance — the entity's own id is always available to the component rendering it, so no element that can repeat is ever given a static id. Locate with `page.getByTestId("...")`; Playwright's `getByTestId` defaults to the `data-testid` attribute, so no config override is needed.

Every interactive element a Requirement 2-17 Acceptance Criterion touches gets one. This is close to exhaustive coverage of the app's interactive surface, grouped by component file:

| Component file | Element | `data-testid` |
|---|---|---|
| `components/auth/LoginForm.tsx` | email input | `login-email-input` |
| | password input | `login-password-input` |
| | submit button | `login-submit-button` |
| | form-level error | `login-form-error` |
| `components/auth/RegisterForm.tsx` | name input | `register-name-input` |
| | email input | `register-email-input` |
| | password input | `register-password-input` |
| | submit button | `register-submit-button` |
| `components/board-dashboard/CreateBoardForm.tsx` | name input | `create-board-name-input` |
| | submit button | `create-board-submit-button` |
| `components/board-dashboard/BoardList.tsx` | each board entry (link) | `board-list-item-{boardId}` |
| | empty state | `board-list-empty` |
| | error state + retry | `board-list-error`, `board-list-retry-button` |
| `components/board/BoardHeader.tsx` | rename trigger button | `board-rename-button` |
| | delete trigger button | `board-delete-button` |
| | rename input | `board-rename-input` |
| | rename save/cancel | `board-rename-save-button`, `board-rename-cancel-button` |
| `components/board/BoardView.tsx` | members-panel toggle | `board-members-toggle-button` |
| `components/shared/ConfirmDialog.tsx` (via `BaseModal`) | dialog wrapper | `confirm-dialog` |
| | confirm button | `confirm-dialog-confirm-button` |
| | cancel button | `confirm-dialog-cancel-button` |
| `components/board-column/AddColumnForm.tsx` | name input | `add-column-input` |
| | submit button | `add-column-submit-button` |
| `components/board-column/BoardColumn.tsx` | column container | `column-{columnId}` |
| | drag handle | `column-drag-handle-{columnId}` |
| | rename trigger / input / save / cancel | `column-rename-button-{columnId}`, `column-rename-input-{columnId}`, `column-rename-save-button-{columnId}`, `column-rename-cancel-button-{columnId}` |
| | delete trigger | `column-delete-button-{columnId}` |
| | add-card input / submit | `column-add-card-input-{columnId}`, `column-add-card-submit-button-{columnId}` |
| | "no cards match filter" message | `column-filtered-empty-{columnId}` |
| `components/card-item/CardItem.tsx` | card container | `card-item-{cardId}` |
| | drag handle | `card-drag-handle-{cardId}` |
| | select (open detail) | `card-open-button-{cardId}` |
| | quick-delete button | `card-delete-button-{cardId}` |
| | assignee initials badge | `card-assignee-badge-{cardId}` |
| | staleness badge | `card-stale-badge-{cardId}` |
| `components/card-detail/CardDetailView.tsx` | dialog wrapper | `card-detail-dialog` |
| | title input (edit) / display (view) | `card-detail-title-input`, `card-detail-title` |
| | description input (edit) / display (view) | `card-detail-description-input`, `card-detail-description` |
| | due-date input | `card-detail-due-date-input` |
| | edit/save/cancel/delete buttons | `card-detail-edit-button`, `card-detail-save-button`, `card-detail-cancel-button`, `card-detail-delete-button` |
| | close button | `card-detail-close-button` |
| `components/card-detail/AssigneePicker.tsx` | select | `card-assignee-select` |
| `components/card-detail/CardLabelPicker.tsx` | popover trigger | `label-picker-trigger-button` |
| | search input | `label-picker-search-input` |
| | per-label toggle | `label-toggle-{labelId}` |
| | per-label edit trigger | `label-edit-button-{labelId}` |
| | create-new trigger | `label-create-button` |
| | editor name input | `label-editor-name-input` |
| | editor per-color swatch | `label-editor-color-{colorName}` |
| | editor save/delete | `label-editor-save-button`, `label-editor-delete-button` |
| `components/card-detail/CardCommentThread.tsx` | comment list item | `comment-item-{commentId}` |
| | per-comment delete button | `comment-delete-button-{commentId}` |
| | add-comment textarea | `comment-input` |
| | add-comment submit | `comment-submit-button` |
| `components/card-detail/CardAttachmentList.tsx` | attachment list item | `attachment-item-{attachmentId}` |
| | per-attachment delete button | `attachment-delete-button-{attachmentId}` |
| | file input | `attachment-file-input` |
| | upload trigger button | `attachment-upload-button` |
| | upload error message | `attachment-upload-error` |
| `components/board/MemberPanel.tsx` | member list item | `member-item-{userId}` |
| | per-member role select | `member-role-select-{userId}` |
| | per-member remove button | `member-remove-button-{userId}` |
| `components/board/InviteMemberForm.tsx` | email input | `invite-email-input` |
| | role select | `invite-role-select` |
| | submit button | `invite-submit-button` |
| | inline error | `invite-form-error` |
| `components/board/BoardFilterBar.tsx` | trigger button | `filter-trigger-button` |
| | clear-filters button | `filter-clear-button` |
| | active-filter count | `filter-active-count` |
| | per-option checkbox | `filter-member-{optionKey}`, `filter-duedate-{optionKey}`, `filter-label-{labelId}` |
| `components/shared/NotificationBell.tsx` | bell button | `notification-bell-button` |
| | unread badge | `notification-badge-count` |
| `components/shared/NotificationPanel.tsx` | panel wrapper | `notification-panel` |
| | mark-all-read button | `notification-mark-all-read-button` |
| | per-notification row | `notification-item-{notificationId}` |
| `components/shared/SearchBar.tsx` | search input | `search-input` |
| `components/shared/SearchResultsPanel.tsx` | results panel | `search-results-panel` |
| | per-result row | `search-result-{resourceType}-{resourceId}` |
| | no-results message | `search-no-results` |
| `components/shared/BaseToast.tsx` | toast container | `toast-{toastId}` |
| | dismiss button | `toast-dismiss-button-{toastId}` |
| `components/shared/UserMenu.tsx` | menu trigger | `account-menu-button` |
| `components/shared/AppShell.tsx` | logout button (sits beside the menu, not inside it) | `account-menu-logout-item` |
| | "Edit Profile" menu item | `account-menu-profile-item` |
| `components/account/ProfileForm.tsx` | name input | `profile-name-input` |
| | email input | `profile-email-input` |
| | submit button | `profile-submit-button` |
| `components/my-tasks/MyTasksList.tsx` | per-Board group | `my-tasks-group-{boardId}` |
| | per-Card entry | `my-tasks-card-{cardId}` |

`BaseInput`/`BaseButton` already spread `...rest` onto their native `<input>`/`<button>`, so every call site above only needs to pass `data-testid="..."` as a prop — no change to either shared component. `ConfirmDialog`/`BaseModal` is the one shared surface used by every delete/remove confirmation in the app; rather than parameterize its `data-testid` per call site (which every other Requirement's spec file would then need to know), it keeps one static `confirm-dialog`/`confirm-dialog-confirm-button`/`confirm-dialog-cancel-button` set, since the app only ever shows one `ConfirmDialog` open at a time — a spec file scopes its *message* assertion (e.g. "Delete board"), not a dynamic id, to disambiguate which deletion it's confirming.

This is a comprehensive, additive-only change to `frontend/` (new `data-testid` props; no markup structure, styling, or behavior changes) and is the first implementation task in `tasks.md`, landing before any spec file that depends on it.

### Requirement 7's "move": keyboard, not mouse drag

Card reordering is built on `@dnd-kit`, whose per-item drag handle already exposes a keyboard sensor (confirmed on both the Column and Card handles via their existing `aria-label`s — `` `Column: ${name}, press space to pick up` `` / `` `Card: ${title}, press space to pick up` ``, per `task-management-frontend` Requirement 11.6's keyboard-operable alternative). Requirement 7's move is implemented as a keyboard sequence on the Card's drag handle (now also reachable via `card-drag-handle-{cardId}`) — `Space` (pick up), `ArrowDown`/`ArrowRight` as needed (move), `Space` (drop) — rather than a simulated mouse drag. `@dnd-kit` mouse-drag simulation is a known Playwright pain point (synthetic `mousemove` doesn't reliably trigger its pointer sensor), while the keyboard path is a plain, scriptable sequence of key presses with no pointer-timing flakiness. This also matches the Introduction's scoping note: real drag-and-drop *interaction* (the gesture itself) stays out of this spec's scope — Requirement 7 tests the move's *outcome and persistence*, not the gesture. If the keyboard sensor turns out not to support cross-Column moves (only reordering within a Column), fall back to calling the move API directly for the state change and keep the spec's own assertions (post-move render, refresh persistence) unchanged — Requirement 7 cares about the result being correctly persisted and rendered, not which input method produced it.

## Data Models

TypeScript shapes shared between `fixtures/apiSetup.ts` and the spec files that consume them (illustrative, not exhaustive — each mirrors the subset of the backend's own response schema a Journey actually reads):

```ts
interface TestUserCredentials {
  email: string;
  password: string;
}

interface TestBoard {
  id: string;
  name: string;
}

interface TestColumn {
  id: string;
  boardId: string;
  name: string;
}

interface TestCard {
  id: string;
  boardId: string;
  columnId: string;
  title: string;
}

interface TestLabel {
  id: string;
  boardId: string;
  name: string;
  color: string;
}
```

`TestColumn`/`TestCard`/`TestLabel` all carry their parent `boardId` (and `TestCard` its `columnId`) because the backend's own routes are nested the same way — e.g. a Card lives at `/api/boards/<board_id>/columns/<column_id>/cards/<card_id>`, never a flat `/api/cards/<card_id>` — so `apiSetup.ts`'s helpers take the parent object (`createCard(request, token, column, title)`) and derive every path segment from it, rather than making each call site thread three separate ids through by hand.

`OWNER_CREDENTIALS`, `MEMBER_CREDENTIALS`, and `VIEWER_CREDENTIALS` (all `TestUserCredentials`) are built once, in `fixtures/env.ts`, from the six `.env.test` variables in the Configuration table above, and imported by any file that needs to log in as a given Test User outside the `ownerPage`/`memberPage`/`viewerPage` fixtures (e.g. `apiSetup.ts`'s `apiLogin`, which needs the same credentials to obtain a token for API-driven setup).

## Correctness Properties

*A property is a characteristic that should hold true across every run of this suite.* These are properties of the suite's own design — violating one would make a passing run misleading rather than just make a Journey fail honestly — not properties of the application under test (those are `task-management-frontend`'s own Correctness Properties 1-10).

### Property 1: Fixture data never collides

For any two Journeys, or any two runs of the same Journey, every Board/Column/Card/Label/Comment/Attachment name and every registration email created via `uniqueName()`/`uniqueEmail()` is distinct — no fixture created by one run or Journey is ever read, matched, or mutated by another.

**Validates: Requirements 18.2**

### Property 2: AUTH precedes every subsequent step

For any spec file, no `test.step` after the AUTH Precondition runs until `loginAs()`'s `expect(page).toHaveURL("/")` has resolved for every `Page` that file uses — a Journey never acts on a `page` that hasn't finished authenticating.

**Validates: Requirements 1.1, 1.4**

### Property 3: Setup and the asserted action never share a transport

For any spec file, the one action its Requirement's Acceptance Criteria names as the thing under test is always invoked through `page` (the browser), and every other precondition that file needs is always invoked through `apiSetup.ts` (the API) — no spec file uses the API for its asserted action, and none uses the browser for a precondition it doesn't itself assert on.

**Validates: Requirements 2.6, 3.4, 4.6, 5.5, 6.5, 7.5, 8.5, 9.4, 10.4, 11.4, 12.5, 13.5, 14.6, 15.5, 16.5, 17.5**

### Property 4: A cleanup failure never fails the test it runs after

For any Journey's `afterEach` cleanup call, an error thrown by that call (including a 404 from a Test Board the Journey already deleted itself) is caught and logged, never rethrown — the test's own pass/fail result, already determined before `afterEach` runs, is unaffected by it.

**Validates: Requirements 18.2**

### Property 5: A missing credential fails before any browser launches

For any of the six required `.env.test` variables left unset or empty, `playwright.config.ts`'s `assertEnv()` throws, naming that variable, before `webServer` starts and before any test file's `beforeEach`/fixture setup runs — never as a failure attributed to the first Journey that happens to need it.

**Validates: Requirements 1.5**

## Error Handling

| Failure | Handling |
|---|---|
| A required `.env.test` variable is missing/empty | `assertEnv()` throws a named-variable error at config-load time; no `webServer`/browser starts (Requirement 1.5, Correctness Property 5) |
| `webServer` (Flask or Next.js) fails to start | Playwright aborts the whole run before any test executes, surfacing the process's own stderr |
| An `apiSetup.ts` precondition call fails (non-2xx) | Thrown as-is (not swallowed/retried) — a broken fixture-setup call must look like a setup failure, not get mistaken for the Journey's own assertion failing |
| A UI assertion times out | Playwright's default action/assertion timeout applies; the failure captures a screenshot and a `retain-on-failure` Trace (Requirement 18.3) |
| Transient browser-level flakiness (not a setup failure) | `playwright.config.ts`'s `retries` (1 on CI, 0 locally) re-runs the test, not the API setup that already succeeded within the same `test.beforeEach`/test body |
| Journey's own `afterEach` cleanup call fails (e.g. Board already deleted by the Journey itself) | Caught and logged, never thrown (Correctness Property 4) — a 404 on cleanup is expected whenever a Journey already deleted its own Test Board (e.g. Requirement 2) |

## Testing Strategy

This section covers how the suite itself (not the application under test) is kept correct and maintainable.

| Concern | Approach |
|---|---|
| Type safety | `tsc --noEmit` over `e2e/` runs in CI ahead of `playwright test`, catching a renamed `data-testid` constant or a fixture-shape mismatch before it burns a browser run |
| Lint | `e2e/` gets a minimal ESLint config (TypeScript rules only — no React/JSX rules needed, since spec files aren't components) |
| CI execution | Single `chromium` project (see "Execution" below) runs on every PR touching `frontend/`, `app/`, or `e2e/` itself; `playwright-report/` and any failure's trace/screenshots are uploaded as build artifacts |
| Flake isolation | `retries: 1` on CI only (`process.env.CI ? 1 : 0`); a Journey that still fails on retry is treated as a real regression, not quarantined silently |
| Coverage check | The Requirements Traceability table below is the suite's own coverage report — any new Requirement 2-17-equivalent added to `requirements.md` without a matching row/spec file is a review-time catch, not a runtime one |

## Requirements Traceability

| Requirement | Spec file | `task-management-frontend` Requirement(s) |
|---|---|---|
| 1 — AUTH | `fixtures/auth.ts` | 2 |
| 2 — Board Rename/Delete | `req02-board-rename-delete.spec.ts` | 5 |
| 3 — Card Assignee | `req03-card-assignee.spec.ts` | 20 |
| 4 — Board Filtering | `req04-board-filtering.spec.ts` | 24 |
| 5 — Notifications (Member → Owner) | `req05-notifications-member-to-owner.spec.ts` | 21 |
| 6 — Notifications (Owner → Member) | `req06-notifications-owner-to-member.spec.ts` | 21 |
| 7 — Card Move + Persistence | `req07-card-move-persistence.spec.ts` | 10, 11.6 |
| 8 — Viewer RBAC | `req08-viewer-rbac.spec.ts` | 16 (+ 5-10, 12, 13 per-Role rules) |
| 9 — Logout/Route Protection | `req09-logout-route-protection.spec.ts` | 3 |
| 10 — Registration/First Login | `req10-registration-first-login.spec.ts` | 1, 2 |
| 11 — Comment Add/Delete | `req11-comment-add-delete.spec.ts` | 13 |
| 12 — Column Management | `req12-column-management.spec.ts` | 7 |
| 13 — Label Management | `req13-label-management.spec.ts` | 12 |
| 14 — Board Membership | `req14-board-membership.spec.ts` | 6 |
| 15 — Global Search | `req15-global-search.spec.ts` | 23 |
| 16 — Attachment Management | `req16-attachment-management.spec.ts` | 14 |
| 17 — Profile/My Tasks | `req17-profile-my-tasks.spec.ts` | 26, 27 |
| 18 — Test Execution and Isolation | `playwright.config.ts` + conventions above | — |

## Execution

`playwright.config.ts`: `testDir: "./tests"`, single `chromium` project for V1 (`task-management-frontend` Requirement 17's responsive-layout/cross-device concerns are a different Requirement 17, in that other spec, and are out of this spec's scope regardless — kept to one viewport/engine so CI stays fast; more projects can be added later without changing any spec file), `trace: "retain-on-failure"`, `screenshot: "only-on-failure"` (Requirement 18.3), `fullyParallel: true` since every Journey is self-isolated (Requirement 18.2, Correctness Property 1) and nothing shares mutable state across test files. `npx playwright test` runs headless by default; `npx playwright test --headed` / `--debug` cover Requirement 18.4's local-debugging support with no extra scripting needed, since both are built into the Playwright CLI.

`retries: 1` (unconditional, not only on CI) and `timeout: 45_000` (up from Playwright's 30s default): observed during Phase 3 implementation that `next dev` (Turbopack) under `fullyParallel`'s concurrent load is noticeably slower than a production build, occasionally pushing a single action past the default timeout for reasons unrelated to any real regression (confirmed by re-running the same Journey alone, which always passed). A retry absorbs exactly this class of dev-server-specific slowness without masking a genuine failure, which fails again on retry too.

## Open Questions for Implementation

All three resolved during Phase 1/2 implementation (`tasks.md`'s Notes section has the detail):

1. ~~Confirm `CardAttachmentList.tsx`'s per-Attachment delete control gets its `data-testid` added consistently with the comment list's~~ — resolved in Task 1.4: `attachment-delete-button-{attachmentId}`.
2. ~~Confirm a liveness endpoint exists for the `webServer` health checks~~ — resolved in Task 2.2: `GET /api/openapi.json` is used (see "Running processes" above), not a `/api/health` route, which doesn't exist.
3. ~~Confirm the exact set of `filter-member-{optionKey}`/`filter-duedate-{optionKey}` key values~~ — resolved in Task 1.2: `no-member`/`assigned-to-me`/`{userId}` for Member; the `DueDateFilterOption` value itself (`overdue`/`due_today`/`due_this_week`/`no_due_date`) for Due Date.
