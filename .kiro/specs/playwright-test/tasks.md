# Implementation Plan: Playwright E2E Test Suite

## Overview

This plan builds the suite in four ordered phases. **(1)** add `data-testid` attributes to `frontend/` first — every later phase's locators depend on them, so writing even one spec file before they land would mean rewriting its locators afterward. **(2)** scaffold the standalone `e2e/` Playwright project (config, env loading, fixtures) — the AUTH Precondition (Requirement 1) and the API-setup helpers are shared by every Journey, so they're built once before any Journey file. **(3)** write one spec file per Journey Requirement (2-17), in the same order `requirements.md` lists them, each self-contained once Phases 1-2 exist. **(4)** wire the suite into CI last, once it's green locally — a flaky or broken suite shouldn't block PRs before it's proven to work.

Each task references the `playwright-test` `requirements.md` acceptance criteria it implements and the `design.md` section/table row it follows.

## Tasks

- [ ] 1. Frontend `data-testid` attributes (additive only, per design.md's "Locator strategy" table)
  - [ ] 1.1 Auth and Board Dashboard components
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

- [ ] 2. `e2e/` project scaffold
  - [ ] 2.1 Initialize the `e2e/` package
    - `e2e/package.json` (`@playwright/test` only dependency), `e2e/tsconfig.json`, install Playwright browsers (`npx playwright install chromium`)
    - _Requirements: N/A (project setup)_
    - _Design: Architecture → Project layout_

  - [ ] 2.2 Implement `playwright.config.ts`
    - Loads `.env.test` from the repo root; `assertEnv()` fails fast on any of the six missing Test User variables (Requirement 1.5, Correctness Property 5); `webServer` entries for the Flask backend and Next.js frontend with `reuseExistingServer: true`; `testDir: "./tests"`; single `chromium` project; `trace: "retain-on-failure"`, `screenshot: "only-on-failure"` (Requirement 18.3); `fullyParallel: true`; `retries: process.env.CI ? 1 : 0`
    - _Requirements: 1.5, 18.1, 18.3, 18.4_
    - _Design: Architecture → Running processes, Configuration and environment variables; Execution; Error Handling_

  - [ ] 2.3 Implement `fixtures/testData.ts`
    - `uniqueName(prefix)`, `uniqueEmail()` per design.md's Correctness Property 1
    - _Requirements: 18.2_
    - _Design: Components and Interfaces → `fixtures/testData.ts`; Correctness Properties → Property 1_

  - [ ] 2.4 Implement `fixtures/apiSetup.ts`
    - `apiLogin`, `createTestBoard`, `createColumn`, `createCard`, `createLabel`, `assignLabel`, `inviteMember`, `assignCard`, `addComment`, `deleteBoard`, each a direct authenticated call to the real backend REST endpoints (no DB-direct shortcuts), returning the `TestBoard`/`TestColumn`/`TestCard`/`TestLabel` shapes from design.md's Data Models section
    - _Requirements: N/A (shared test infrastructure); supports the setup half of every Journey's Acceptance Criteria_
    - _Design: Components and Interfaces → `fixtures/apiSetup.ts`; Data Models; Correctness Properties → Property 3_

  - [ ] 2.5 Implement `fixtures/auth.ts` — the AUTH Precondition (Requirement 1)
    - `OWNER_CREDENTIALS`/`MEMBER_CREDENTIALS`/`VIEWER_CREDENTIALS` built from `.env.test`; `loginAs(browser, credentials)` driving the real login form via `data-testid` locators and asserting `toHaveURL("/")`; `test.extend` exposing `ownerPage`/`memberPage`/`viewerPage` fixtures, each its own `browser.newContext()`
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
    - _Design: Components and Interfaces → `fixtures/auth.ts`; Correctness Properties → Property 2_

  - [ ] 2.6 Add the Requirement 16 attachment fixture file
    - `e2e/support/files/sample-attachment.txt`, a few bytes, well under the 10 MB limit
    - _Requirements: N/A (test fixture data); supports Requirement 16_
    - _Design: Architecture → Project layout_

  - [ ] 2.7 Checkpoint — scaffold smoke test
    - Write one throwaway test using `ownerPage` that asserts the Board Dashboard renders after login, run it headed and headless, confirm `webServer` starts both processes from a cold state, confirm `assertEnv()` actually throws when a `.env.test` variable is temporarily removed. Delete the throwaway test once confirmed (it's superseded by the real Journey files in Phase 3, not a Requirement 2-17 Journey itself).

- [ ] 3. Journey spec files (Requirements 2-17)
  - [ ] 3.1 `req02-board-rename-delete.spec.ts`
    - Create Test Board via UI, rename it (valid + empty/whitespace-only rejected), delete with confirmation, assert gone from Dashboard and its URL
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_
    - _Design: Requirements Traceability (Requirement 2)_

  - [ ] 3.2 `req03-card-assignee.spec.ts`
    - API-setup a Test Board + Member invite + Column + Card; assign Card to Member via UI, assert selected + shown on Card Item; unassign, assert cleared
    - _Requirements: 3.1, 3.2, 3.3, 3.4_
    - _Design: Requirements Traceability (Requirement 3)_

  - [ ] 3.3 `req04-board-filtering.spec.ts`
    - API-setup a Test Board with one Card per filter dimension (assigned-to-owner, unassigned, overdue, labeled); exercise Member/Due Date/Label filters and Clear filters via UI, asserting visible-Card sets at each step
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_
    - _Design: Requirements Traceability (Requirement 4)_

  - [ ] 3.4 `req05-notifications-member-to-owner.spec.ts`
    - Two contexts (`ownerPage`, `memberPage`); API-setup a shared Test Board + Card; Member assigns/comments on the Card via UI; assert Owner's badge increments, panel lists it, click marks read and navigates
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_
    - _Design: Requirements Traceability (Requirement 5)_

  - [ ] 3.5 `req06-notifications-owner-to-member.spec.ts`
    - Mirrors 3.4 in the opposite direction: Owner assigns the Card to Member via UI; assert Member's badge/panel/read/navigation
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_
    - _Design: Requirements Traceability (Requirement 6)_

  - [ ] 3.6 `req07-card-move-persistence.spec.ts`
    - API-setup a Test Board with two Columns and one Card; move the Card via the drag handle's keyboard sequence (per design.md's "Requirement 7's 'move'" decision); assert new Column immediately, then reload and assert it still holds; assert a failed move reverts before any reload
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
    - _Design: Requirements Traceability (Requirement 7); Components and Interfaces → Requirement 7's "move"_

  - [ ] 3.7 `req08-viewer-rbac.spec.ts`
    - `ownerPage` API-setup's a Test Board + Column + labeled Card, invites Viewer; `viewerPage` asserts every owner/member-only control is absent (rename/delete/add-Column/add-Card/drag, Label popover controls, Comment form, Assignee control) while read-only content still renders
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_
    - _Design: Requirements Traceability (Requirement 8)_

  - [ ] 3.8 `req09-logout-route-protection.spec.ts`
    - Logged-in Owner hitting `/login` redirects to Dashboard; logout clears the stored session and navigates to `/login`; a Protected Route URL after logout redirects back to `/login`
    - _Requirements: 9.1, 9.2, 9.3, 9.4_
    - _Design: Requirements Traceability (Requirement 9)_

  - [ ] 3.9 `req10-registration-first-login.spec.ts`
    - `uniqueEmail()`-generated account registers via UI and lands on the Dashboard with no separate login step; invalid-field submission blocked with inline errors; reload restores the session without re-login
    - _Requirements: 10.1, 10.2, 10.3, 10.4_
    - _Design: Requirements Traceability (Requirement 10)_

  - [ ] 3.10 `req11-comment-add-delete.spec.ts`
    - API-setup a Test Board/Column/Card; add a Comment via UI, reload, assert it persisted; delete it via UI with confirmation, reload, assert it's gone
    - _Requirements: 11.1, 11.2, 11.3, 11.4_
    - _Design: Requirements Traceability (Requirement 11)_

  - [ ] 3.11 `req12-column-management.spec.ts`
    - Create, rename (valid + invalid rejected), and delete a Column via UI on an API-setup'd Test Board; deleting a Column with a Card shows the cards-will-be-deleted warning and removes both
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_
    - _Design: Requirements Traceability (Requirement 12)_

  - [ ] 3.12 `req13-label-management.spec.ts`
    - Create a Label via the Card Detail View's popover on an API-setup'd Card, toggle it on/off, delete it with confirmation, assert each state change on the Card Item and in the Card Detail View
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_
    - _Design: Requirements Traceability (Requirement 13)_

  - [ ] 3.13 `req14-board-membership.spec.ts`
    - On an API-setup'd Test Board, invite the Member Test User via UI, assert not-found error for an unregistered email, change the Member's role, remove the Member with confirmation, and assert the sole-remaining-owner conflict Toast on attempting to demote/remove the Owner itself
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_
    - _Design: Requirements Traceability (Requirement 14)_

  - [ ] 3.14 `req15-global-search.spec.ts`
    - API-setup a Test Board/Card with a unique title and a Comment with unique text; search for each via the Search Bar, assert the matching result and its location breadcrumb; search a non-matching query and assert the "no results" message
    - _Requirements: 15.1, 15.2, 15.3, 15.4_
    - _Design: Requirements Traceability (Requirement 15)_

  - [ ] 3.15 `req16-attachment-management.spec.ts`
    - On an API-setup'd Card, upload `support/files/sample-attachment.txt` via UI, assert the progress indicator and the resulting list entry; attempt an over-size upload and assert it's blocked with an inline error; delete the uploaded Attachment with confirmation
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5_
    - _Design: Requirements Traceability (Requirement 16)_

  - [ ] 3.16 `req17-profile-my-tasks.spec.ts`
    - Navigate to `/profile`, assert pre-populated fields, submit a new unique name, assert the confirmation Toast and the updated name's propagation, then restore the original name; API-setup a Test Board/Card assigned to the Owner, navigate to `/my-tasks`, assert it's grouped under the Board's name, and assert selecting it opens the Card Detail View on the Board page
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5_
    - _Design: Requirements Traceability (Requirement 17)_

  - [ ] 3.17 Checkpoint — full suite green
    - Run `npx playwright test` end-to-end against a clean local database; fix any flake (re-run twice to rule out timing issues) before declaring a Journey done; ask the user before proceeding to Phase 4 if any Journey can't pass without an application-code change (as opposed to a test-code fix).

- [ ] 4. CI integration
  - [ ] 4.1 Add a CI workflow step running the suite
    - Install dependencies, `npx playwright install --with-deps chromium`, run `npx playwright test`, upload `playwright-report/` and any failure traces/screenshots as build artifacts, gated on the same PR triggers as the frontend's own Jest suite
    - _Requirements: 18.1, 18.3, 18.4_
    - _Design: Testing Strategy → CI execution_
