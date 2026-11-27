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
