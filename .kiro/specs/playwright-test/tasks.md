# Implementation Plan: Playwright E2E Test Suite

## Overview

This plan builds the suite in four ordered phases. **(1)** add `data-testid` attributes to `frontend/` first — every later phase's locators depend on them, so writing even one spec file before they land would mean rewriting its locators afterward. **(2)** scaffold the standalone `e2e/` Playwright project (config, env loading, fixtures) — the AUTH Precondition (Requirement 1) and the API-setup helpers are shared by every Journey, so they're built once before any Journey file. **(3)** write one spec file per Journey Requirement (2-17), in the same order `requirements.md` lists them, each self-contained once Phases 1-2 exist. **(4)** wire the suite into CI last, once it's green locally — a flaky or broken suite shouldn't block PRs before it's proven to work.

Each task references the `playwright-test` `requirements.md` acceptance criteria it implements and the `design.md` section/table row it follows.

## Tasks

- [x] 1. Frontend `data-testid` attributes (additive only, per design.md's "Locator strategy" table)
  - [x] 1.1 Auth and Board Dashboard components
    - Add `data-testid` to `components/auth/LoginForm.tsx` (email/password inputs, submit button, form error), `components/auth/RegisterForm.tsx` (name/email/password inputs, submit button), `components/board-dashboard/CreateBoardForm.tsx` (name input, submit button), `components/board-dashboard/BoardList.tsx` (per-board link `board-list-item-{boardId}`, empty state, error state + retry)
    - No change to any component's props, rendering logic, or styling — `data-testid` only
    - _Requirements: N/A (test infrastructure, enables Requirements 2, 9, 10)_
    - _Design: Components and Interfaces → Locator strategy table_

  - [ ] 1.2 Board page components
    - Add `data-testid` to `components/board/BoardHeader.tsx` (rename/delete trigger buttons, rename input, save/cancel, members toggle), `components/shared/ConfirmDialog.tsx` (dialog wrapper, confirm/cancel buttons — static ids per design.md, since only one is ever open), `components/board/MemberPanel.tsx` (per-member item, role select, remove button), `components/board/InviteMemberForm.tsx` (email input, role select, submit button, inline error), `components/board/BoardFilterBar.tsx` (trigger, clear-filters, active-filter count, per-option checkboxes — confirm the exact `filter-member-{optionKey}`/`filter-duedate-{optionKey}` key values per design.md's Open Question 3 while touching this file)
    - _Requirements: N/A (test infrastructure, enables Requirements 2, 4, 14)_
    - _Design: Components and Interfaces → Locator strategy table_

  - [ ] 1.3 Column and Card components
    - Add `data-testid` to `components/board-column/AddColumnForm.tsx` (name input, submit button), `components/board-column/BoardColumn.tsx` (column container, drag handle, rename trigger/input/save/cancel, delete trigger, add-card input/submit, filtered-empty message — all per-`columnId`), `components/card-item/CardItem.tsx` (card container, drag handle, open button, quick-delete button, assignee badge, stale badge — all per-`cardId`)
    - _Requirements: N/A (test infrastructure, enables Requirements 4, 7, 12)_
    - _Design: Components and Interfaces → Locator strategy table; Requirement 7's "move": keyboard, not mouse drag_

  - [ ] 1.4 Card Detail View and its sub-components
    - Add `data-testid` to `components/card-detail/CardDetailView.tsx` (dialog wrapper, title/description/due-date fields in both modes, edit/save/cancel/delete/close buttons), `components/card-detail/AssigneePicker.tsx` (select), `components/card-detail/CardLabelPicker.tsx` (popover trigger, search input, per-label toggle/edit, create trigger, editor name input, per-color swatch, editor save/delete), `components/card-detail/CardCommentThread.tsx` (per-comment item and delete button, add-comment textarea, submit), `components/card-detail/CardAttachmentList.tsx` (per-attachment item and delete button, file input, upload trigger, upload error)
    - Resolves design.md's Open Question 1 (`CardAttachmentList.tsx`'s delete-button disambiguation) as part of this task
    - _Requirements: N/A (test infrastructure, enables Requirements 3, 11, 13, 16)_
    - _Design: Components and Interfaces → Locator strategy table_

  - [ ] 1.5 Cross-cutting shared components
    - Add `data-testid` to `components/shared/NotificationBell.tsx` (bell button, badge), `components/shared/NotificationPanel.tsx` (panel, mark-all-read, per-notification item), `components/shared/SearchBar.tsx` (search input), `components/shared/SearchResultsPanel.tsx` (panel, per-result row, no-results message), `components/shared/BaseToast.tsx` (per-toast container and dismiss button), `components/shared/UserMenu.tsx` (menu trigger, logout item, profile-link item)
    - _Requirements: N/A (test infrastructure, enables Requirements 5, 6, 9, 15)_
    - _Design: Components and Interfaces → Locator strategy table_

  - [ ] 1.6 Profile and My Tasks page components
    - Add `data-testid` to `components/account/ProfileForm.tsx` (name/email inputs, submit button), `components/my-tasks/MyTasksList.tsx` (per-Board group `my-tasks-group-{boardId}`, per-Card entry `my-tasks-card-{cardId}`)
    - _Requirements: N/A (test infrastructure, enables Requirement 17)_
    - _Design: Components and Interfaces → Locator strategy table_

  - [ ] 1.7 Checkpoint — verify `data-testid` coverage and no regressions
    - Cross-check every row of design.md's Locator strategy table is present in the corresponding component; run `tsc --noEmit` and `eslint` in `frontend/`; manually click through one full flow (register → create Board → add Column/Card → open Card Detail) in a browser to confirm nothing visually or behaviorally changed. Ask the user before starting Phase 2 if any row can't be added as a pure attribute addition (e.g. would require restructuring a component).

- [x] 2. `e2e/` project scaffold
  - [x] 2.1 Initialize the `e2e/` package
    - `e2e/package.json` (`@playwright/test` only dependency), `e2e/tsconfig.json`, install Playwright browsers (`npx playwright install chromium`)
    - _Requirements: N/A (project setup)_
    - _Design: Architecture → Project layout_

  - [x] 2.2 Implement `playwright.config.ts`
    - Loads `.env.test` from the repo root; `assertEnv()` fails fast on any of the six missing Test User variables (Requirement 1.5, Correctness Property 5); `webServer` entries for the Flask backend and Next.js frontend with `reuseExistingServer: true`; `testDir: "./tests"`; single `chromium` project; `trace: "retain-on-failure"`, `screenshot: "only-on-failure"` (Requirement 18.3); `fullyParallel: true`; `retries: process.env.CI ? 1 : 0`
    - _Requirements: 1.5, 18.1, 18.3, 18.4_
    - _Design: Architecture → Running processes, Configuration and environment variables; Execution; Error Handling_

  - [x] 2.3 Implement `fixtures/testData.ts`
    - `uniqueName(prefix)`, `uniqueEmail()` per design.md's Correctness Property 1
    - _Requirements: 18.2_
    - _Design: Components and Interfaces → `fixtures/testData.ts`; Correctness Properties → Property 1_

  - [x] 2.4 Implement `fixtures/apiSetup.ts`
    - `apiLogin`, `createTestBoard`, `createColumn`, `createCard`, `createLabel`, `assignLabel`, `inviteMember`, `assignCard`, `addComment`, `deleteBoard`, each a direct authenticated call to the real backend REST endpoints (no DB-direct shortcuts), returning the `TestBoard`/`TestColumn`/`TestCard`/`TestLabel` shapes from design.md's Data Models section
    - _Requirements: N/A (shared test infrastructure); supports the setup half of every Journey's Acceptance Criteria_
    - _Design: Components and Interfaces → `fixtures/apiSetup.ts`; Data Models; Correctness Properties → Property 3_

  - [x] 2.5 Implement `fixtures/auth.ts` — the AUTH Precondition (Requirement 1)
    - `OWNER_CREDENTIALS`/`MEMBER_CREDENTIALS`/`VIEWER_CREDENTIALS` built from `.env.test`; `loginAs(browser, credentials)` driving the real login form via `data-testid` locators and asserting `toHaveURL("/")`; `test.extend` exposing `ownerPage`/`memberPage`/`viewerPage` fixtures, each its own `browser.newContext()`
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
    - _Design: Components and Interfaces → `fixtures/auth.ts`; Correctness Properties → Property 2_

  - [x] 2.6 Add the Requirement 16 attachment fixture file
    - `e2e/support/files/sample-attachment.txt`, a few bytes, well under the 10 MB limit
    - _Requirements: N/A (test fixture data); supports Requirement 16_
    - _Design: Architecture → Project layout_

  - [x] 2.7 Checkpoint — scaffold smoke test
    - Write one throwaway test using `ownerPage` that asserts the Board Dashboard renders after login, run it headed and headless, confirm `webServer` starts both processes from a cold state, confirm `assertEnv()` actually throws when a `.env.test` variable is temporarily removed. Delete the throwaway test once confirmed (it's superseded by the real Journey files in Phase 3, not a Requirement 2-17 Journey itself).
    - Resolved 2026-11-27: ran against the real local backend (`revotask_dev`, already seeded with all three Test Users) and a real running Next.js dev server — not a fresh cold start, since both were already up on `:5050`/`:3000` from an earlier session; `reuseExistingServer: true` correctly attached to them instead of spawning new ones. The throwaway test passed headless and headed on the first try with no locator fixes needed. `assertEnv()` confirmed to throw (naming the missing variable) before any browser or `webServer` entry starts, verified by forcing `TEST_VIEWER_PASSWORD` empty via the shell. A genuine cold-start (both processes down) was not exercised in this pass.

- [x] 3. Journey spec files (Requirements 2-17)
  - [x] 3.1 `req02-board-rename-delete.spec.ts`
    - Create Test Board via UI, rename it (valid + empty/whitespace-only rejected), delete with confirmation, assert gone from Dashboard and its URL
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_
    - _Design: Requirements Traceability (Requirement 2)_

  - [x] 3.2 `req03-card-assignee.spec.ts`
    - API-setup a Test Board + Member invite + Column + Card; assign Card to Member via UI, assert selected + shown on Card Item; unassign, assert cleared
    - _Requirements: 3.1, 3.2, 3.3, 3.4_
    - _Design: Requirements Traceability (Requirement 3)_

  - [x] 3.3 `req04-board-filtering.spec.ts`
    - API-setup a Test Board with one Card per filter dimension (assigned-to-owner, unassigned, overdue, labeled); exercise Member/Due Date/Label filters and Clear filters via UI, asserting visible-Card sets at each step
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_
    - _Design: Requirements Traceability (Requirement 4)_

  - [x] 3.4 `req05-notifications-member-to-owner.spec.ts`
    - Two contexts (`ownerPage`, `memberPage`); API-setup a shared Test Board + Card; Member assigns/comments on the Card via UI; assert Owner's badge increments, panel lists it, click marks read and navigates
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_
    - _Design: Requirements Traceability (Requirement 5)_

  - [x] 3.5 `req06-notifications-owner-to-member.spec.ts`
    - Mirrors 3.4 in the opposite direction: Owner assigns the Card to Member via UI; assert Member's badge/panel/read/navigation
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_
    - _Design: Requirements Traceability (Requirement 6)_

  - [x] 3.6 `req07-card-move-persistence.spec.ts`
    - API-setup a Test Board with two Columns and one Card; move the Card via the drag handle's keyboard sequence (per design.md's "Requirement 7's 'move'" decision); assert new Column immediately, then reload and assert it still holds; assert a failed move reverts before any reload
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
    - _Design: Requirements Traceability (Requirement 7); Components and Interfaces → Requirement 7's "move"_

  - [x] 3.7 `req08-viewer-rbac.spec.ts`
    - `ownerPage` API-setup's a Test Board + Column + labeled Card, invites Viewer; `viewerPage` asserts every owner/member-only control is absent (rename/delete/add-Column/add-Card/drag, Label popover controls, Comment form, Assignee control) while read-only content still renders
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_
    - _Design: Requirements Traceability (Requirement 8)_

  - [x] 3.8 `req09-logout-route-protection.spec.ts`
    - Logged-in Owner hitting `/login` redirects to Dashboard; logout clears the stored session and navigates to `/login`; a Protected Route URL after logout redirects back to `/login`
    - _Requirements: 9.1, 9.2, 9.3, 9.4_
    - _Design: Requirements Traceability (Requirement 9)_

  - [x] 3.9 `req10-registration-first-login.spec.ts`
    - `uniqueEmail()`-generated account registers via UI and lands on the Dashboard with no separate login step; invalid-field submission blocked with inline errors; reload restores the session without re-login
    - _Requirements: 10.1, 10.2, 10.3, 10.4_
    - _Design: Requirements Traceability (Requirement 10)_

  - [x] 3.10 `req11-comment-add-delete.spec.ts`
    - API-setup a Test Board/Column/Card; add a Comment via UI, reload, assert it persisted; delete it via UI with confirmation, reload, assert it's gone
    - _Requirements: 11.1, 11.2, 11.3, 11.4_
    - _Design: Requirements Traceability (Requirement 11)_

  - [x] 3.11 `req12-column-management.spec.ts`
    - Create, rename (valid + invalid rejected), and delete a Column via UI on an API-setup'd Test Board; deleting a Column with a Card shows the cards-will-be-deleted warning and removes both
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_
    - _Design: Requirements Traceability (Requirement 12)_

  - [x] 3.12 `req13-label-management.spec.ts`
    - Create a Label via the Card Detail View's popover on an API-setup'd Card, toggle it on/off, delete it with confirmation, assert each state change on the Card Item and in the Card Detail View
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_
    - _Design: Requirements Traceability (Requirement 13)_

  - [x] 3.13 `req14-board-membership.spec.ts`
    - On an API-setup'd Test Board, invite the Member Test User via UI, assert not-found error for an unregistered email, change the Member's role, remove the Member with confirmation. (The former sole-remaining-owner conflict scenario was dropped from Requirement 14 — see CHANGELOG V10 — since `MemberPanel.tsx` never renders a role-select/remove control for an owner row at all, leaving nothing in the UI to click.)
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5_
    - _Design: Requirements Traceability (Requirement 14)_

  - [x] 3.14 `req15-global-search.spec.ts`
    - API-setup a Test Board/Card with a unique title and a Comment with unique text; search for each via the Search Bar, assert the matching result and its location breadcrumb; search a non-matching query and assert the "no results" message
    - _Requirements: 15.1, 15.2, 15.3, 15.4_
    - _Design: Requirements Traceability (Requirement 15)_

  - [x] 3.15 `req16-attachment-management.spec.ts`
    - On an API-setup'd Card, upload `support/files/sample-attachment.txt` via UI, assert the progress indicator and the resulting list entry; attempt an over-size upload and assert it's blocked with an inline error; delete the uploaded Attachment with confirmation
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5_
    - _Design: Requirements Traceability (Requirement 16)_

  - [x] 3.16 `req17-profile-my-tasks.spec.ts`
    - Navigate to `/profile`, assert pre-populated fields, submit a new unique name, assert the confirmation Toast and the updated name's propagation, then restore the original name; API-setup a Test Board/Card assigned to the Owner, navigate to `/my-tasks`, assert it's grouped under the Board's name, and assert selecting it opens the Card Detail View on the Board page
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5_
    - _Design: Requirements Traceability (Requirement 17)_

  - [x] 3.17 Checkpoint — full suite green
    - Run `npx playwright test` end-to-end against a clean local database; fix any flake (re-run twice to rule out timing issues) before declaring a Journey done; ask the user before proceeding to Phase 4 if any Journey can't pass without an application-code change (as opposed to a test-code fix).
    - Resolved 2026-11-27: all 16 Journeys pass, run against the same already-running local `revotask_dev` database/backend/frontend from Phase 2 (not a freshly-seeded clean database). Ran the full suite 3 times total; `req12-column-management.spec.ts` flaked once under full 16-test concurrency (resolved by the single retry `playwright.config.ts` now configures — see its Phase-3 Notes entry below) and otherwise passed clean. Per user request (asked via AskUserQuestion), 3 real application bugs surfaced by these Journeys were fixed in `frontend/` rather than left failing — see the Notes entries below for each; all three are small, isolated hook changes, verified with `tsc --noEmit`/`eslint` plus the specific Journey that had caught each one.

- [ ] 4. CI integration — deferred
  - [ ] 4.1 Add a CI workflow step running the suite
    - Install dependencies, `npx playwright install --with-deps chromium`, run `npx playwright test`, upload `playwright-report/` and any failure traces/screenshots as build artifacts, gated on the same PR triggers as the frontend's own Jest suite
    - _Requirements: 18.1, 18.3, 18.4_
    - _Design: Testing Strategy → CI execution_
    - Deferred 2026-11-27, per user request: this task's own premise ("gated on the same PR triggers as the frontend's own Jest suite") doesn't hold — there is no `.github/workflows/` directory at all in this repo, for any suite (backend Pytest, frontend, or this one), and the frontend has no Jest set up either (no `test` script, no `jest.config`, no Jest dependency). Building this repo's first-ever CI workflow from scratch (trigger conditions, a Postgres service container, seeding the three Test Users, secrets) is a bigger decision than "add a step" — asked the user, who chose to skip it for now rather than stand up CI infrastructure the project doesn't otherwise use yet. The suite runs fine locally (`npx playwright test` from `e2e/`); revisit this task if/when the project adopts GitHub Actions.

## Notes

- No task in this plan is marked optional (`*`): unlike `task-management-frontend`'s plan, there are no separate property-based tests to skip — Correctness Properties 1-5 are structural properties of the suite's own design, verified at each phase's checkpoint task (1.7, 2.7, 3.17) rather than by dedicated property-test code.
- Implemented 2026-11-27: Tasks 2.1-2.7 complete. `@playwright/test` installed at `1.65.1` (the `^1.49.0` in `package.json` is a floor, not a pin). `npx tsc --noEmit` passes clean in `e2e/`.
- Task 2.1 added a `fixtures/env.ts` file not explicitly named in design.md's original Architecture tree (which only listed `auth.ts`/`testData.ts`/`apiSetup.ts`): it owns `.env.test` loading, `assertEnv()`, `BASE_URL`/`API_BASE_URL`, and the three `TestUserCredentials` constants, since `playwright.config.ts` needs the first two and `fixtures/auth.ts`/`apiSetup.ts` both need the credentials — one shared module avoided duplicating the env-reading logic across three files. design.md's tree and Components and Interfaces section are updated to include it.
- Task 2.2 resolved design.md's former Open Question 2 while implementing: the backend has no `/api/health` route at all (confirmed by grep); `GET /api/openapi.json` (`app/blueprints/docs/routes.py`) is used instead, since it's already public and cheap. The backend `webServer` command is `.venv/bin/flask run -p 5050` (the repo's existing virtualenv), run with `cwd` at the repo root so Flask's own `python-dotenv` integration picks up the root `.env` (`FLASK_APP=app:create_app`) the same way a developer running it manually would.
- Task 2.4's route paths were taken directly from `app/blueprints/*/routes.py` and `*/schema.py` (not assumed): Cards, Comments, and Label-assignment all nest under `/api/boards/<board_id>/...` (Cards further under `.../columns/<column_id>/cards/<card_id>`) rather than a flat `/api/cards/<card_id>` — hence `TestCard` carrying both `boardId` and `columnId` (Data Models, updated). `assignLabel` posts `{label_id}` in the body to `/api/boards/<board_id>/cards/<card_id>/labels`, not a `label_id` path segment as an earlier draft of this plan assumed.
- Implemented 2026-11-27: Tasks 1.1-1.7 complete. `tsc --noEmit`, `eslint`, and `next build` all pass clean in `frontend/` after every `data-testid` addition. No live backend + seeded-database browser click-through was performed in this pass (no running Playwright session yet) — Task 2.7's scaffold smoke test is the first point these selectors actually get exercised against a real browser; treat that as the real verification, not this checkpoint's static checks alone.
- Task 1.2 resolved design.md's Open Question 3 while touching `BoardFilterBar.tsx`: `filter-member-{optionKey}` uses the literal keys `no-member`/`assigned-to-me`/`{member.user_id}`; `filter-duedate-{optionKey}` uses `DueDateFilterOption`'s own value directly (`overdue`/`due_today`/`due_this_week`/`no_due_date`), not a kebab-cased transform of it.
- Task 1.4 resolved design.md's Open Question 1 while touching `CardAttachmentList.tsx`: each attachment's delete button now carries `attachment-delete-button-{attachmentId}`, the same per-entity disambiguation pattern `CardCommentThread.tsx`'s comments already used.
- Tasks 1.2 and 1.5 corrected two design.md documentation inaccuracies found while implementing: the Board members-panel toggle button lives in `BoardView.tsx`, not `BoardHeader.tsx`; and the account menu's logout control is a plain `BaseButton` beside `UserMenu` in `AppShell.tsx`, not a `UserMenuItem` inside the menu itself. design.md's Locator strategy table is updated to match; the `data-testid` values themselves (`board-members-toggle-button`, `account-menu-logout-item`) were kept as already planned.
- `BaseInput`, `BaseButton`, `BaseModal`, `ErrorState`, and `StalenessBadge` each gained one or two new optional props (`data-testid`/`errorTestId`/`testId`/`closeTestId`/`titleTestId`) to let call sites tag their internal error text, dialog wrapper, close button, or dialog title without duplicating markup — additive only, default `undefined`, no behavior change for an existing call site that doesn't pass one.
- Implemented 2026-11-27: Tasks 3.1-3.17 complete, 16/16 Journeys passing. Three real `frontend/` bugs were found by these Journeys (confirmed by direct network/DB inspection before touching any code, each reproduced standalone outside the suite first) and fixed, per explicit user request:
  - **Board rename reverted after saving** (caught by `req02-board-rename-delete.spec.ts`): `hooks/useBoardSettings.ts`'s `useEffect` re-seeded `confirmedName` from `BoardContext`'s `board.name` on every `isEditing` transition, including the one right after a successful rename — and since this hook's own PATCH call never updates `BoardContext` (it has no setter), that re-seed always overwrote the just-renamed value with the stale pre-rename name. Fixed by keying the effect only on `board` (not `isEditing`); `confirmedName` isn't read anywhere while `isEditing` is true, so dropping that guard changes nothing else.
  - **Notification Panel never rendered any Notification** (caught by `req05`/`req06`'s notification Journeys): `hooks/useNotificationPanel.ts` requested `/api/notifications` typed as a bare `Notification[]`, but the backend returns `{items: [...], pagination: {...}}` (confirmed via a direct `curl`) — so `notifications.length` was always `undefined`, making both the "has items" and "is empty" render branches false and the panel permanently show nothing. Fixed by typing the response as `{items: Notification[]}` and reading `.items`.
  - **A `?card=` deep link didn't open the Card Detail View when already on that Board's page** (caught by `req15-global-search.spec.ts`; `req17`'s My Tasks Journey happened not to trigger it, since it navigates from `/my-tasks`, a different route): `hooks/useBoardViewController.ts`'s `appliedCardParamRef` was a plain boolean, "has this effect ever run" — but Next.js App Router doesn't remount the page for a query-only navigation on the same `[boardId]` segment (e.g. searching for a different Card while already viewing its Board), so the ref stayed `true` from the first page load (`?card=` absent) and silently blocked every later `?card=` value from ever being applied. Fixed by storing the last-*applied* card id instead of a boolean, so a genuinely new id still opens.
  - All three fixes verified with `tsc --noEmit`/`eslint` in `frontend/` and by re-running the specific Journey (and then the full suite) until green.
- `fixtures/auth.ts` gained a fourth fixture, `cleanupBoard`, added while implementing Tasks 3.1-3.16 (design.md's "Cleanup" section described the behavior but hadn't named which file owns it): a Journey calls `cleanupBoard(board, token)` once after creating its Test Board, and the fixture deletes every registered Board in its own teardown (always runs, pass or fail), rather than each of the 14 Board-creating spec files repeating its own `test.afterEach`. Verified board count in `revotask_dev` is unchanged across a full suite run (16 Boards created and deleted, net zero).
- `playwright.config.ts`'s `retries`/`timeout` were tightened from the original plan (`retries: process.env.CI ? 1 : 0`) to `retries: 1` unconditionally and `timeout: 45_000`, after `req12-column-management.spec.ts` flaked once under full 16-Journey concurrency against `next dev` (passed immediately when re-run alone) — a dev-server-performance characteristic, not a bug; see design.md's Execution section.
- Superseded by the entry below: the suite no longer touches `revotask_dev` at all. The ~70 leftover Boards this note originally left in place (from before `cleanupBoard` existed, and from running against `revotask_dev` before the dedicated-database fix) were deleted once the user asked about them, after confirming the exact deletion pattern against every Board name first; the user's own Boards were left untouched. See CHANGELOG V13.
- Implemented 2026-11-27 (after the user noticed `revotask_dev` filling up with Test Boards): isolated the suite onto dedicated ports (`:5055`/`:3100`) and a dedicated `revotask_e2e` database, instead of reusing the developer's own dev servers/database. `reuseExistingServer: true` on the project's *normal* ports was the actual root cause — it reused whatever the developer already had running, regardless of any `DATABASE_URL` override, since no new process (and thus no override) was ever spawned. Two follow-on fixes this needed, found by actually running it: a `CORS_ORIGINS` override (the e2e frontend's new origin wasn't allow-listed) and a dedicated `.next-e2e` build directory via `next.config.ts`'s `E2E_DIST_DIR` (`next dev` refuses a second instance sharing one `.next` directory even on a different port). See CHANGELOG V13 and design.md's "Running processes" section for the full writeup.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4", "1.5", "1.6"] },
    { "id": 1, "tasks": ["1.7"] },
    { "id": 2, "tasks": ["2.1"] },
    { "id": 3, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6"] },
    { "id": 4, "tasks": ["2.7"] },
    {
      "id": 5,
      "tasks": [
        "3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "3.8",
        "3.9", "3.10", "3.11", "3.12", "3.13", "3.14", "3.15", "3.16"
      ]
    },
    { "id": 6, "tasks": ["3.17"] },
    { "id": 7, "tasks": ["4.1"] }
  ]
}
```
