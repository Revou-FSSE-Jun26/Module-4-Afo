# Changelog

## V1 - Initial Release
- Initial requirements.md generated from the existing draft notes (reusable AUTH precondition; `Owner` journeys for board rename/delete, card assignee management, and board filtering; a multi-actor notifications journey), formalized against the current `task-management-frontend` implementation and the `.env.test` seeded Test Users (`TEST_USER_EMAIL`/`TEST_USER_PASSWORD`, `TEST_MEMBER_EMAIL`/`TEST_MEMBER_PASSWORD`).
- The draft's "Edit Comments" journey was dropped and replaced with "Board Rename and Delete": the frontend's comment feature (`CardCommentThread`/`useCardCommentThread`) only supports adding and deleting comments, with no edit capability, so a literal "Edit Comments" E2E journey would test behavior that does not exist.
- Added Requirement 6 (Test Execution and Isolation) covering environment-driven base URLs, per-Journey test data isolation, failure diagnostics (screenshot/trace), and headless/headed execution — not covered by the original draft but required for the suite to be rerunnable in CI.
- design.md and tasks.md not yet created.

## V2 - 2026-11-27
### Changes
- Added Requirement 6 (Multi-Actor Journey — Card Assignment Notification): the Owner Test User assigns a Card to the Member Test User, and the Member Test User's context is asserted to receive, read, and navigate from the resulting Notification.
- Renumbered the former Requirement 6 (Test Execution and Isolation) to Requirement 7, with no content changes.

### Reason
- Per user request, to cover the assignment-triggered Notification path from the assigner's (Owner) side to the assignee's (Member) side, which Requirement 5 did not cover — Requirement 5 only covers the Member triggering a Notification that the Owner receives.

### Impact
- Affected requirements: Requirement 6 (new); former Requirement 6 renumbered to Requirement 7 (no content change).
- Affected design: none yet (design.md not yet created).
- Affected implementation tasks: none yet (tasks.md not yet created).

## V3 - 2026-11-27
### Changes
- Added Requirement 7 (Owner Journey — Card Move Across Columns and Refresh Persistence): moves a Card from one Column to another, then reloads the Board page and asserts the new Column placement survives the refresh.
- Renumbered the former Requirement 7 (Test Execution and Isolation) to Requirement 8, with no content changes.

### Reason
- Per user request, to catch the specific failure mode where a Card's move to another Column applies only as an Optimistic Update on the frontend but is never actually persisted by the backend — a bug a refresh-less assertion would miss entirely.

### Impact
- Affected requirements: Requirement 7 (new); former Requirement 7 renumbered to Requirement 8 (no content change).
- Affected design: none yet (design.md not yet created).
- Affected implementation tasks: none yet (tasks.md not yet created).

## V4 - 2026-11-27
### Changes
- Added 11 new Requirements (8-18), inserted before the former Requirement 8 (renumbered to Requirement 19, no content change):
  - Requirement 8: Viewer Journey — Role-Based Access Control
  - Requirement 9: Logout and Route Protection
  - Requirement 10: Registration and First Login
  - Requirement 11: Comment Add and Delete with Refresh Persistence
  - Requirement 12: Column Management (Create, Rename, Delete)
  - Requirement 13: Label Management and Assignment
  - Requirement 14: Board Membership Management
  - Requirement 15: Global Search
  - Requirement 16: Attachment Management
  - Requirement 17: Due Date Reminder
  - Requirement 18: User Profile Page and My Tasks Page
- Extended Requirement 1 (AUTH) to support a third actor, the Viewer Test User, and to require `TEST_VIEWER_EMAIL`/`TEST_VIEWER_PASSWORD` in `.env.test`.
- Added Glossary terms: Viewer Test User, Newly Registered Test User, Test File.
- Updated the Introduction's "not yet covered" list, since most of the previously-named gaps (Column/Card CRUD, labels, attachments, search, account settings) are now covered by Requirements 8-18.

### Reason
- Per user request, to round out journey coverage across the remaining `task-management-frontend` requirements the user and the assistant identified as high-value E2E candidates not yet in this spec (permission boundaries, onboarding, and the remaining CRUD surfaces), after the user asked for journey suggestions without committing them to the spec first.

### Impact
- Affected requirements: Requirement 1 (extended); Requirements 8-18 (new); former Requirement 8 renumbered to Requirement 19 (no content change); Glossary (3 new terms); Introduction (gap list updated).
- Affected design: none yet (design.md not yet created).
- Affected implementation tasks: none yet (tasks.md not yet created).
- Open dependency: `.env.test` needs `TEST_VIEWER_EMAIL`/`TEST_VIEWER_PASSWORD` added before Requirement 8 can run; not yet present as of this version.

## V5 - 2026-11-27
### Changes
- Resolved V4's open dependency: added `TEST_VIEWER_EMAIL`/`TEST_VIEWER_PASSWORD` to `.env.test` (`e2e-viewer@example.com` / `TestPassword123!`), and removed the "not present / must be added" caveats from requirements.md's Requirement 1.5 and the Viewer Test User glossary entry now that it holds.
- Removed the leftover plain-text notes ("Notification", "Filter", "Assignee oleh pemilik board") at the bottom of `.env.test`, since those scratch notes are now formalized as Requirements 3, 4, 5, and 6.

### Reason
- Per user request, to unblock Requirement 8 (Viewer Journey) before implementation.

### Impact
- Affected requirements: Requirement 1.5 and the Viewer Test User glossary entry (wording only, no scope change).
- Affected design: none yet (design.md not yet created).
- Affected implementation tasks: none yet (tasks.md not yet created).
- A registered `e2e-viewer@example.com` account must still exist in whichever database the suite runs against (same manual/seed-script requirement that already applied to the Owner and Member Test Users).

## V10 - 2026-11-27
### Changes
- Removed Requirement 14's former AC5 (sole-remaining-owner role-change/removal conflict Toast); renumbered the former AC6 ("THE Journey SHALL create and operate only on its own Test Board...") to AC5.

### Reason
- While implementing `req14-board-membership.spec.ts`, found `frontend/components/board/MemberPanel.tsx` renders its role-select/remove controls only when `member.role !== "owner"` — unconditionally, for every owner row, not only when they're the Board's sole owner. There is consequently no button or `<select>` in the DOM that could ever target an owner (sole or otherwise), so this AC described a browser interaction with nothing to click. Per user request, dropped rather than kept as an untestable assertion or faked through a non-UI path.

### Impact
- Affected requirements: Requirement 14 (AC5 removed, former AC6 renumbered to AC5; no other Requirement renumbered, since this was the last Requirement's own internal acceptance criterion, not a whole Requirement).
- Affected design: none (design.md's Requirements Traceability table already points `req14-board-membership.spec.ts` at Requirement 6 generally, not at a specific AC number).
- Affected implementation tasks: tasks.md's Task 3.13 description for `req14-board-membership.spec.ts` no longer includes the sole-owner conflict scenario.

## V6 - 2026-11-27
### Changes
- Added design.md: standalone Playwright project at repo-root `e2e/` (sibling of `frontend/` and `app/`), one spec file per Journey Requirement (2-18), `webServer`-managed frontend/backend processes, env-var-driven base URLs, an API-setup/UI-verification test data split, the `ownerPage`/`memberPage`/`viewerPage` Journey Fixture implementing Requirement 1, a locator-conventions section grounded in an actual pass over the component markup, and a Requirements Traceability table cross-referencing each Journey to its `task-management-frontend` Requirement.
- Identified four frontend testability/accessibility gaps (ambiguous per-comment delete buttons, unlabeled board/column rename inputs, ambiguous per-column controls on multi-column boards, `CardDetailView`'s missing accessible name while editing) and proposed them as small additive `aria-label` fixes to land as a `tasks.md` task ahead of the Requirements that need them, with a documented locator-scoping fallback for any left unfixed.
- Decided Requirement 7's Card move uses `@dnd-kit`'s keyboard sensor (focus handle, Space, Arrow keys, Space) rather than simulated mouse drag, since `@dnd-kit` pointer-sensor simulation is a known Playwright flakiness source and the Introduction already scopes the drag gesture itself out of this spec.

### Reason
- Per user request to proceed to design.md, grounded in a direct read of the backend's auth/CORS/JWT wiring and a targeted survey of the frontend component markup (forms, dialogs, toasts, notification bell/panel, filter bar) to base locator and architecture decisions on what the code actually renders rather than assumption.

### Impact
- Affected requirements: none (design.md implements, and does not change, Requirements 1-19).
- Affected design: design.md (new).
- Affected implementation tasks: none yet (tasks.md not yet created) — design.md's "Open Questions for Implementation" and proposed aria-label additions are intended to become tasks.md's first tasks.

## V7 - 2026-11-27
### Changes
- Removed Requirement 17 (Due Date Reminder) entirely. Renumbered the former Requirement 18 (User Profile Page and My Tasks Page) to Requirement 17, and the former Requirement 19 (Test Execution and Isolation) to Requirement 18.
- Updated the Introduction to explicitly name Due Date Reminder as excluded (not merely deferred) and explain why.

### Reason
- While surveying `CardDetailView.tsx` for the data-testid plan, found Due Date Reminder (`task-management-frontend` Requirement 25) is unimplemented in both `task-management-backend` and `task-management-frontend` — confirmed by `grep -r "Reminder\|reminder_lead_time" frontend/` and `grep -r "reminder_lead_time" app/` both returning nothing. It exists only as written requirements (referenced in `task-management-frontend/design.md`'s "Pending dependency" note), not as code. Per user request, dropped rather than kept as a Journey that would fail against a feature that doesn't exist.

### Impact
- Affected requirements: Requirement 17 (removed); former Requirement 18 renumbered to 17; former Requirement 19 renumbered to 18 (no content change to either besides the number); Introduction (updated).
- Affected design: design.md's spec-file list, Requirements Traceability table, and Execution section's requirement-number references updated to match (see design.md CHANGELOG entry, if tracked there) — folded into this version since design.md has no separate versioning.
- Affected implementation tasks: none yet (tasks.md not yet created).

## V8 - 2026-11-27
### Changes
- Switched design.md's locator strategy from accessible selectors (`getByRole`/`getByLabel`) to `data-testid` as the primary convention, per user request. Replaced the earlier 4-gap aria-label table with a comprehensive per-component `data-testid` table covering every interactive element touched by Requirements 2-17 (~25 component files, both page-singleton ids and per-entity ids like `card-item-{cardId}`).
- Restructured design.md to match this project's required design-doc template (enforced by the Kiro spec linter): added `## Components and Interfaces`, `## Data Models`, `## Correctness Properties` (5 numbered properties with `**Validates: Requirements ...**` lines), `## Error Handling`, and `## Testing Strategy` sections; moved the project-layout tree and locator/keyboard-move content under the appropriate new sections.
- Fixed stale cross-references left over from V7's renumbering (requirement count in Overview, the `Requirement 9-18` actor list corrected to `9-17`, `Requirement 19.x` references corrected to `18.x`, the Traceability table, and disambiguated the "Requirement 17" mention in Execution as `task-management-frontend`'s own Requirement 17, not this spec's).

### Reason
- Per user request to make elements reliably gettable by Playwright via `data-testid`, confirmed (on asking) to mean comprehensive coverage across all 18 Requirements rather than only the previously-identified ambiguous spots. The template restructuring followed from the Kiro IDE's own design-doc lint surfacing missing required/recommended sections after the first design.md draft.

### Impact
- Affected requirements: none (data-testid is a design/implementation detail; Requirements 1-18's behavior is unchanged).
- Affected design: design.md substantially restructured and expanded (see Changes above).
- Affected implementation tasks: none yet (tasks.md not yet created) — the `data-testid` table is now the concrete checklist for tasks.md's first task (additive `frontend/` changes, landing before any dependent spec file).

## V9 - 2026-11-27
### Changes
- Added tasks.md: four ordered phases — (1) add `data-testid` to `frontend/` per design.md's Locator strategy table, grouped by component area, ending in a manual-regression checkpoint; (2) scaffold `e2e/` (config, env loading, `testData.ts`/`apiSetup.ts`/`auth.ts` fixtures, the Requirement 16 fixture file), ending in a scaffold smoke-test checkpoint; (3) one task per Journey spec file (Requirements 2-17), ending in a full-suite-green checkpoint; (4) CI wiring, done last so a flaky/broken suite can't block PRs before it's proven green locally.

### Reason
- Per user request to proceed to tasks.md, ordered so every later phase only ever depends on something already built in an earlier one (no spec file is written against a `data-testid` or fixture that doesn't exist yet).

### Impact
- Affected requirements: none (tasks.md implements, and does not change, Requirements 1-18).
- Affected design: none (tasks.md follows design.md as written).
- Affected implementation tasks: tasks.md (new) — all tasks currently unchecked; no code written yet.

## V11 - 2026-11-27
### Changes
- Implemented Phases 1-3 (Tasks 1.1-3.17): `data-testid` added across ~25 `frontend/` components, the `e2e/` suite scaffolded, and all 16 Journey spec files written. Full suite passes (16/16).
- Fixed three real `frontend/` bugs these Journeys surfaced, each confirmed independently (network/DB inspection, reproduced standalone) before being fixed:
  - `hooks/useBoardSettings.ts`: a rename's displayed name was immediately reverted by a `useEffect` re-seeding from `BoardContext`'s stale `board.name` on every `isEditing` transition; now keyed only on `board`.
  - `hooks/useNotificationPanel.ts`: the Notification Panel never rendered anything because it typed `GET /api/notifications`'s response as a bare array when the backend actually returns `{items, pagination}`; now reads `.items`.
  - `hooks/useBoardViewController.ts`: a `?card=` deep link (from Search or My Tasks) silently failed to open the Card Detail View when the user was already on that Card's Board page, because a boolean "ran once" ref blocked every subsequent query-param change on the same (non-remounted) page; now tracks the last-applied card id instead.
- Added a `cleanupBoard` fixture to `fixtures/auth.ts` (not originally named as its own file in design.md's Architecture tree) so every Board-creating Journey can register its Board for deletion once, instead of repeating a `test.afterEach` in 14 files.
- Tightened `playwright.config.ts`'s `retries`/`timeout` (`retries: 1` unconditionally, `timeout: 45_000`) after observing one `next dev`-concurrency-induced flake, confirmed not to reproduce when that Journey runs alone.

### Reason
- Per user request to continue implementation into Phase 3. The three bugs were not anticipated by design.md; they surfaced from actually running the Journeys against the real app rather than from any design review, and the user explicitly asked (via a clarifying question) for all three to be fixed now rather than left failing.

### Impact
- Affected requirements: none (behavior fixes only; no Requirement 1-18 wording changed).
- Affected design: design.md's `fixtures/auth.ts` section (documents `cleanupBoard`) and Execution section (documents the `retries`/`timeout` change and why).
- Affected implementation tasks: tasks.md's Phase 3 checklist (all checked) and Notes (the three bug writeups, the `cleanupBoard` fixture, and the retries/timeout change).
- `frontend/`: `hooks/useBoardSettings.ts`, `hooks/useNotificationPanel.ts`, `hooks/useBoardViewController.ts` — three small, isolated bug fixes, outside this spec's own files but made in service of it.

## V12 - 2026-11-27
### Changes
- Deferred Task 4.1 (CI integration). No code changed; tasks.md's Task 4.1 is annotated as deferred rather than left silently unchecked.

### Reason
- Per user request, after asking what value CI integration would actually add: there is no `.github/workflows/` directory, or any CI, anywhere in this repo today — not for the backend's Pytest suite, not for the frontend (which has no Jest set up at all, despite Task 4.1's original wording assuming one), not for anything. Standing up this repo's first-ever CI pipeline (trigger conditions, a Postgres service container, seeding the three Test Users, secrets) is a larger decision than the task's original one-line scope implied. The user decided it isn't worth it yet for a project without existing CI usage; the suite runs fine locally via `npx playwright test` from `e2e/`.

### Impact
- Affected requirements: none.
- Affected design: none (design.md's Testing Strategy → CI execution entry already described the intended shape; it's simply not built yet).
- Affected implementation tasks: tasks.md's Task 4.1 annotated "Deferred" with the reasoning above; Phase 4's heading marked "— deferred". Revisit if/when the project adopts GitHub Actions.

## V13 - 2026-11-27
### Changes
- Isolated the suite from the developer's own database and dev servers: the backend and frontend `webServer` entries now run on dedicated ports (`:5055`/`:3100`, not the project's normal `:5050`/`:3000`) against a new, dedicated `revotask_e2e` database (migrated, with the three Test Users registered), passed via each entry's `env` option (`DATABASE_URL`, `CORS_ORIGINS`, `NEXT_PUBLIC_API_BASE_URL`).
- Added `E2E_DATABASE_URL` to `fixtures/env.ts`'s exports, and changed `E2E_BASE_URL`/`E2E_API_BASE_URL`'s defaults from `:3000`/`:5050` to `:3100`/`:5055`.
- Added `distDir: process.env.E2E_DIST_DIR ? ".next-e2e" : ".next"` to `frontend/next.config.ts`, and `.next-e2e/` to `frontend/.gitignore`: `next dev` refuses a second instance sharing one `.next` directory even on a different port, which blocked the e2e frontend from starting alongside a developer's own running dev server.
- Deleted 67 Boards from `revotask_dev` (pattern `^Board( Renamed)? <timestamp>-<suffix>$`, previewed before deleting, confirmed against every other Board name in the table first) — leftover from every run before this isolation existed. The developer's own Boards (e.g. "Kerja finance") were left untouched.

### Reason
- The user noticed `revotask_dev` filling up with dozens of Test Boards after running the suite and asked whether a separate database was needed. Root cause: `reuseExistingServer: true` pointed at the project's *normal* dev ports meant Playwright always reused whatever the developer already had running for their own manual use, writing every Journey's Boards into their real working database instead of an isolated one. Dedicated ports are necessary, not just a dedicated `DATABASE_URL`, since reusing the normal ports would keep attaching to the developer's own already-running (and differently-configured) servers regardless of any env override passed to a *new* process that never gets spawned.

### Impact
- Affected requirements: none.
- Affected design: design.md's "Running processes" section (renamed to "Running processes, on dedicated ports and a dedicated database") and its Configuration and environment variables table, documenting the dedicated ports/database, the CORS fix, and the Next.js dev-server-lock fix.
- Affected implementation tasks: none (this is a correction to Task 2.2's existing implementation, not a new task).
- `frontend/next.config.ts`, `frontend/.gitignore`: additive (`distDir` override, new gitignore entry) — no behavior change for a normal `next dev`/`next build` run, since `E2E_DIST_DIR` is unset outside the e2e suite's own `webServer` process.

## V14 - 2026-11-27
### Changes
- `playwright.config.ts`'s `reporter` now always includes the HTML reporter (`[["list"], ["html", { open: "never" }]]`), not only when `process.env.CI` is set. Added `e2e/README.md`, a short "how to run this" doc (setup, running, troubleshooting) separate from the spec docs.

### Reason
- The user ran `npx playwright show-report` after a local run and got "No report found" — the reporter was HTML-only on CI and plain `list` locally, so a local run never wrote `playwright-report/` for that command to open. `open: "never"` keeps a passing local run from popping a browser tab unasked, while still leaving the report on disk for `show-report` to find.

### Impact
- Affected requirements: none.
- Affected design: none (design.md didn't specify the local/CI reporter split this changes).
- Affected implementation tasks: none (a correction to Task 2.2's existing implementation).

## V15 - 2026-11-27
### Changes
- `playwright.config.ts`'s `webServer` is now only started when `E2E_BASE_URL` points at `localhost`/`127.0.0.1` (`IS_LOCAL_TARGET`); against a deployed target (e.g. the Vercel production URL) the suite skips spawning local `flask run`/`npm run dev` processes entirely and talks to the already-running deployment instead. `timeout` is also raised from 45s to 90s per test against a non-local target, since every action is now a real network round trip instead of localhost.
- Fixed a genuine (if narrow) race in `req12-column-management.spec.ts`: `createColumn` renders an optimistic placeholder Column under a client-generated temp id (itself a real UUID) before the server confirms it under its real id; confirmation swaps the Column's `id`, which — keyed by `column.id` in `BoardView.tsx` — unmounts the placeholder's DOM node rather than updating it in place. The test used to resolve its working `columnId` from whichever matching element appeared first (the placeholder, locally resolved near-instantly to the confirmed id before the test's next action). Against a real deployment the round trip is slow enough that the test could still be holding the placeholder's id when it got unmounted mid-click. The test now reads the confirmed id directly off the `POST .../columns` response instead of the DOM.

### Reason
- Ran the full suite against the newly deployed production URLs (Vercel + Supabase) per the project's deliverable requirement that the E2E suite pass against the live deployment, not just localhost. First run: 14/16 passed. `req05`/`req06` (notification journeys) failed waiting for the notification panel to populate after the unread-count badge already updated — traced to the Flask API's Vercel Function region (Washington D.C., default) being geographically far from the Supabase database's region (Singapore); moving the Function region to Singapore fixed both. Second run: 15/16 passed; `req12` failed consistently (not just under concurrency, as a prior local flake of the same test had been) on a `locator.click` against an element that existed moments earlier, now detached — traced to the optimistic-placeholder-id race described above, which real network latency reliably exposes but near-zero local latency does not.

### Impact
- Affected requirements: none (both fixes are test-infrastructure/test-code corrections; no behavior changed in `app/` or `frontend/` outside the test itself).
- Affected design: none.
- Affected implementation tasks: none.
- Result: 16/16 passed against `https://module-4-afo-r191.vercel.app` (frontend) / `https://module-4-afo.vercel.app` (API). Report committed at `e2e/playwright-report/`.
- Noted for follow-up, not fixed here (out of scope — would require touching `applyConfirmedColumn`/`applyConfirmedCard`/`applyConfirmedLabel` and each component's React `key`, a broader change than this run called for): the same temp-id-then-real-id-swap pattern is used by `createCard` and `createLabel` too, so the same narrow race could in principle affect a real user clicking a just-created Card or Label on a slow connection, not just this test.
