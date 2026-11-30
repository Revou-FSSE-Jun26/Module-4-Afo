# Changelog

## V1 - Initial Release
- Initial requirements.md generated as a separate spec from `task-management-backend`, covering Requirements 1-17: user registration, login and session persistence, logout and route protection, the board dashboard, board settings (rename/delete), board membership management, column management, column reordering, card management, card move and reorder, label management and assignment, comment management, attachment management, the card staleness indicator, role-based UI controls, responsive layout, and loading/error feedback.

## V2 - 2026-11-12
### Changes
- Added Requirement 11 (Drag-and-Drop Interaction Scope) to requirements.md, defining: which elements are draggable (Columns, Cards only — not Boards, members, Labels, Comments, or Attachments); mouse and touch input parity; drag preview and Drop Placeholder rendering; cross-Column drop targets for Cards; cancel-on-Escape/invalid-drop behavior; a keyboard-operable reorder alternative; auto-scroll near container edges; single-item-only dragging (no multi-select); and the explicit exclusion of OS file drag-and-drop (handled separately by Requirement 14's attachment upload flow).
- Renumbered former Requirements 11-17 to 12-18 to make room for the new Requirement 11, immediately after Requirement 10 (Card Move and Reorder).
- Added a "Drop Placeholder" Glossary term and expanded the "Drag-and-Drop Reorder" Glossary term to reference the new scope requirement.
- Updated the cross-reference in Requirement 16 (formerly 15, Role-Based UI Controls) from "Requirements 5 through 13" to "Requirements 5 through 14" to account for the renumbering.

### Reason
- Per user request, to make explicit what drag-and-drop does and does not cover in this spec, since Requirements 8 and 10 described reorder/move outcomes but not the interaction's input methods, accessibility fallback, or scope boundaries.

### Impact
- Affected requirements: Requirement 11 (new); Requirements 12-18 renumbered (no content changes beyond the renumbering and the one cross-reference fix in Requirement 16).
- Affected design: none yet (design.md not yet created).
- Affected implementation tasks: none yet (tasks.md not yet created).

## V3 - 2026-11-12
### Changes
- Updated design.md's "Session persistence and token expiry" section: since `task-management-backend` V4 switched the auth token to a JWT, the frontend now decodes the token's own `exp` claim client-side (no signature verification, purely a local UX check) instead of computing and storing a separately-tracked `expiresAt` value.
- Replaced the "opaque token, not a JWT" dependency note in the Overview with a "Resolved dependency" note pointing to `task-management-backend` V4.

### Reason
- Per user request, following the backend's switch to JWT-based authentication tokens.

### Impact
- Affected requirements: none. Requirement 2 (User Login and Session Persistence) describes only observable client behavior (restore session from a stored, unexpired token; clear it when expired or rejected) and does not name a token format, so no requirements.md change was needed.
- Affected design: "Overview" (dependency note) and "Session persistence and token expiry" sections only; no other section referenced the token's opacity.
- Affected implementation tasks: none yet (tasks.md not yet created).

## V4 - 2026-11-14 to 2026-11-18
### Changes
- Documented a resolved cross-origin dependency in the "API client layer" section: `apiRequest`'s `fetch` call is cross-origin whenever the frontend and backend run on different ports/hosts, which requires the backend to send CORS headers — now satisfied by `task-management-backend` CHANGELOG V5's `Flask-Cors`/`CORS_ORIGINS` addition. Added a local `.env.local` (`NEXT_PUBLIC_API_BASE_URL=http://localhost:5050`) to point the dev server at the locally-running backend.
- Fixed a bug in `BoardView.tsx`'s `resolveCardDropTarget`: it computed a dragged Card's drop index from `column.cards.length`/`findIndex` on `dragPreviewColumns`, a state `onDragOver` had already mutated to include the dragged Card inside its current drop-target Column. This double-counted the dragged Card against itself, sending a `target_position` one past the backend's valid range (`card_service.move_card`'s `siblings` count, which excludes the Card being moved) — most visibly reproducible by dragging a Card into an empty Column, which always failed with a `VALIDATION_ERROR` ("Must be between 0 and 0, inclusive."). Fixed by excluding the active Card (by id) from the Column's Cards before computing the index/length in both the "card" and "column"/"column-dropzone" branches, matching the backend's own siblings-based validation. Updated Requirement 11.4's row in design.md's Requirements Traceability table to document the exclusion rule.
- Verified: `npx tsc --noEmit` passes; manually reproduced the original failure and confirmed the fix via a Python-side simulation of both the old and new index computation against the reported empty-Column case.

### Reason
- Bug fixes found and fixed while manually driving the running frontend+backend together for the user: the CORS dependency blocked every request from the browser, and the drop-target bug blocked moving any Card into an empty Column (surfaced by the user as a live "Please fix the highlighted fields" / `VALIDATION_ERROR` report).

### Impact
- Affected requirements: none. Requirement 10.1/11.4 describe only the observable outcome (a move request is sent "for that target Column and position") and were already correct; the frontend's computation of that position was the defect, not the requirement text.
- Affected design: "API client layer" section (new dependency note) and Requirement 11.4's row in the Requirements Traceability table (new exclusion-rule detail).
- Affected implementation: `components/board/BoardView.tsx` (`resolveCardDropTarget`, `handleDragOver`, `handleDragEnd`), `.env.local` (new, untracked). No task in tasks.md needed renumbering (implementation change, not a specification change, per `change-management.md` Section 5).

## V5 - 2026-11-18
### Changes
- Added Requirement 19 (Account Menu and Password Change) to requirements.md: the User's name is now displayed in the top bar; clicking it opens an Account Menu; its "Reset Password" item opens a form that changes the password via the new backend endpoint.
- Added `components/shared/UserMenu.tsx` (+ `UserMenuItem`): a button showing `user.name`, opening a `role="menu"` panel on click, closed on outside click/Escape/item-select.
- Added `components/account/ChangePasswordForm.tsx`: current/new/confirm-new-password fields (built like `RegisterForm.tsx`), client-side length (8-128) and confirm-match validation before sending, inline `AUTHENTICATION_FAILED`/`VALIDATION_ERROR` handling, success Toast on completion.
- Added `useAuth.changePassword` calling the new `PATCH /api/auth/password`.
- Updated `app/boards/layout.tsx`: the top bar now renders `UserMenu` next to the existing "Log out" button (kept separate, per the user's own choice) and hosts the `ChangePasswordForm` modal.
- Updated design.md: new "Account Menu and Password Change (Requirement 19)" subsection under Components and Interfaces; updated the Error Handling & Toast Mapping table's `AUTHENTICATION_FAILED` row to cover this form's call-site-specific message. Added Task 2.17 to tasks.md.

### Reason
- Per user request: as a logged-in user, they want to see their name, and clicking it should open a menu with (initially) a way to change their password. Confirmed with the user this means an authenticated change-password flow (current + new password), not an email-based forgot-password flow (no email infrastructure exists in this app), and that "Log out" stays a separate control rather than moving into the new menu.

### Impact
- Affected requirements: Requirement 19 (new).
- Affected design: new "Account Menu and Password Change" subsection; `AUTHENTICATION_FAILED` row in the Error Handling & Toast Mapping table.
- Affected implementation: `hooks/useAuth.ts`, `components/shared/UserMenu.tsx` (new), `components/account/ChangePasswordForm.tsx` (new), `app/boards/layout.tsx`. `tsc --noEmit` and `eslint` both pass; the backend endpoint it depends on (`task-management-backend` CHANGELOG V6) was smoke-tested end-to-end.
- Affected tasks: new Task 2.17.

## V6 - 2026-11-21
### Changes
- Tightened `frontend.md` Component Structure #6 ("Extract logic into custom hooks"): a component body may now contain no `useState`/`useEffect`/`useCallback`/`useMemo`/`useReducer` and no validation/handler bodies beyond a one-line call into a hook's returned function — previously the rule only required this of data-fetching/business logic, and State Management #1 separately permitted local-only UI state (`useState` for toggles/drafts/open-closed flags) directly in the component body. Added an explicit exception for `components/shared/` primitives whose entire body is already one thin, non-reusable interaction concern (`BaseModal`, `UserMenu`, `ConfirmDialog`); the exception does not apply to any feature component. Updated State Management #1 to cross-reference the tightened rule.
- Added 17 new hooks and reduced the corresponding 17 components/pages to render-only, closing the gap an audit found between the steering rule and the actual code: `useAuthGuard` (`app/boards/layout.tsx`), `useGuestRedirect` (`GuestGuard`), `useLoginForm` (`LoginForm`), `useRegisterForm` (`RegisterForm`), `useChangePasswordForm` (`ChangePasswordForm`), `useCreateBoardForm` (`CreateBoardForm`), `useBoardSettings` (`BoardHeader`), `useBoardMembers` (`MemberPanel`), `useInviteMemberForm` (`InviteMemberForm`), `useBoardViewController` (`BoardView`), `useBoardLabels` (`LabelPanel`), `useAddColumnForm` (`AddColumnForm`), `useBoardColumn` (`BoardColumn`), `useCardItem` (`CardItem`), `useCardDetailForm` (`CardDetailView`), `useCardCommentThread` (`CardCommentThread`), `useCardAttachmentList` (`CardAttachmentList`). `BaseModal`, `UserMenu`, and `ConfirmDialog` were left as-is under the new shared-primitive exception.
- Updated design.md: added the 17 new hook files to the "Project structure" hooks/ tree, and a new "Custom hook convention" subsection (Architecture) with the full Component → Hook table and the shared-primitive exception's rationale.

### Reason
- Per user request: an audit found 13 components holding local `useState`/`useEffect`/validation/handlers directly rather than in a custom hook — permitted by the existing steering, which this request asked to tighten rather than treat as a one-off cleanup. While extracting those 13, re-grepping `components/` and `app/` against the tightened rule surfaced 4 more components with the same pattern (`AddColumnForm`, `CardItem`, `GuestGuard`, and `app/boards/layout.tsx`'s `BoardsLayout`) that the originally-scoped list had missed; these were fixed too rather than left as immediate violations of the rule just written.

### Impact
- Affected requirements: none. This is an internal architecture rule and its implementation; no observable behavior changed.
- Affected design: "Project structure" hooks/ tree; new "Custom hook convention" subsection.
- Affected implementation: the 17 hook files (new) and their 17 component/page counterparts (reduced to render-only), listed above. `npx tsc --noEmit` and `npx eslint .` both pass.
- Affected tasks: new Task 2.18.

## V7 - 2026-11-19
### Changes
- Added Requirement 20 (Card Assignment) to requirements.md: an `AssigneePicker` control in the Card Detail View lets `owner`/`member` Users assign a Card to a Board member or clear its Assignee, with an optimistic update and revert-on-failure; `viewer` sees it read-only.
- Added Requirement 21 (Notifications) to requirements.md: a Notification Bell in the top bar polls the backend's unread-count endpoint on a 30-second timer while a Session is active, stopping (and clearing the timer) on unmount or Session end; a Notification Panel lists, opens, and marks Notifications read.
- Added Glossary terms `Assignee`, `Notification`, `Notification Bell`, `Notification Panel`.
- Added design.md sections "Card Assignment (Requirement 20)" and "Notifications (Requirement 21)": new `AssigneePicker`/`useCardAssigneePicker`, new `NotificationContext`/`NotificationProvider`/`useNotificationPolling`/`NotificationBell`/`NotificationPanel`/`useNotificationPanel`, including the full `useNotificationPolling` implementation showing the `setInterval`/`clearInterval` lifecycle tied to the `useEffect` cleanup on `token` changes and unmount.
- Updated the Error Handling & Toast Mapping table (`INVALID_ASSIGNEE`, `NOTIFICATION_NOT_FOUND`, and the background-poll-failure row) and added Correctness Properties 5-6 (polling timer lifecycle; unread count reflects only successful polls) and a corresponding Jest-fake-timers row to the Testing Strategy table.
- This is a design-only version: requirements.md and design.md are updated; tasks.md and the actual component/hook implementation are deliberately not yet done, per explicit user request to stop at spec and design for this round.

### Reason
- Per user request, mirroring `task-management-backend` CHANGELOG V7: surface the new backend Notifications (comments, assignments, invites, due/stale cards) to the User via a polling Bell/Panel, and let the frontend assign Cards now that the backend supports it.

### Impact
- Affected requirements: Requirement 20 (new), Requirement 21 (new).
- Affected design: "Card Assignment (Requirement 20)" and "Notifications (Requirement 21)" sections under Components and Interfaces; `NotificationContext` under State Management; Error Handling & Toast Mapping table (3 new/changed rows); Correctness Properties 5-6; Testing Strategy table (new row).
- Affected implementation tasks: none yet — tasks.md intentionally not updated this round; no component, hook, or test code written.

## V8 - 2026-11-21
### Changes
- Added Task 2.19 (Card Assignment, Requirement 20) to tasks.md: `AssigneePicker`/`useCardAssigneePicker`, wired into `CardDetailView` (optimistic update/revert, `canEditContent` gating) and `CardItem` (assignee initials).
- Added Task 2.20 (Notifications, Requirement 21) to tasks.md: `NotificationContext`/`NotificationProvider`/`useNotificationPolling` (the 30s unread-count timer with its `useEffect`-cleanup lifecycle), `NotificationBell`, and `NotificationPanel`/`useNotificationPanel` (list/mark-read/mark-all-read, navigate-or-Toast-on-inaccessible-reference).
- Added optional Tasks 2.21-2.22 (property tests for Properties 5-6, the polling timer lifecycle and the successful-polls-only unread count) and Task 2.23 (component tests for `AssigneePicker`/`NotificationPanel` Role-based rendering and the `INVALID_ASSIGNEE`/`NOTIFICATION_NOT_FOUND` Toast Mapping rows), plus Task 2.24 (checkpoint for Tasks 2.19-2.20).
- Added the previously-missing `## Notes` and `## Task Dependency Graph` sections to tasks.md (covering all of Tasks 1.1-2.24), bringing this spec's tasks.md in line with `task-management-backend`'s tasks.md structure.
- No code, component, or test changes made — this version only adds the implementation tasks; requirements.md and design.md are unchanged from V7.

### Reason
- Per user request, to generate the implementation task list for Requirements 20 (Card Assignment) and 21 (Notifications), whose requirements.md/design.md were added in V7 with tasks.md deliberately left un-updated at that time, per the user's own explicit request to stop at spec and design for that round; mirrors `task-management-backend` CHANGELOG V8.

### Impact
- Affected requirements: none (already added in V7).
- Affected design: none (already added in V7).
- Affected implementation tasks: new Task 2.19, Task 2.20, Tasks 2.21-2.23 (optional), Task 2.24 (checkpoint); new `## Notes` and `## Task Dependency Graph` sections (the latter covering Tasks 1.1-2.24 in full, not only the new tasks, since neither section previously existed in this file).

## V9 - 2026-11-23
### Changes
- Added Requirement 7.7 (Hover Zoom Effect) to Requirement 7 (Column Management) in requirements.md, and the `Hover Zoom Effect` Glossary term: a Column scales up slightly on pointer hover with a smooth CSS transition (not an instant change), reverts the same way on pointer-leave, and never applies while the Column is being dragged or on touch-only input. Added the matching "Column Hover Zoom Effect (Requirement 7.7)" subsection to design.md.
- Implemented Requirement 7.7 directly in code ahead of this tasks.md update: `components/board-column/BoardColumn.tsx` splits the dnd-kit drag `transform`/`transition` (inline style, outer element) from the Tailwind `scale-100`/`hover:scale-[1.02]`/`transition-transform duration-200 ease-out` hover classes (inner element) — found during manual testing that `useSortable`'s inline `transform` style, present even at rest, silently wins over a class targeting the same CSS property on one shared element.
- Added Requirement 22 (Board Navigation Sidebar) to requirements.md: a persistent left sidebar on every `/boards/*` page listing the User's Boards, highlighting the active one, collapsing behind a toggle below the `md:` breakpoint, and staying in sync with Board create/rename/delete without a reload. Added Requirement 23 (Global Search) to requirements.md: a top-bar Search Bar querying Boards/Columns/Cards/Comments, debounced at 300ms, results grouped by type and showing each match's location, navigating to the matched Board or Card. Added Glossary terms `Board Navigation Sidebar`, `Search Bar`, `Search Result`.
- Added design.md sections "Board Navigation Sidebar (Requirement 22)" and "Global Search (Requirement 23)": new `BoardSummaryContext`/`BoardSummaryProvider` (lifts the Board-list fetch out of `useBoardDashboard` so the Dashboard and Sidebar share one fetch and stay in sync), `BoardSidebar`/`useBoardSidebar`, `SearchContext`/`SearchProvider`/`useGlobalSearch` (mirroring the `NotificationContext`/`useNotificationPolling` split), `SearchBar`, `SearchResultsPanel`, and `types/search.ts`. Added Correctness Properties 7-8 (shared Board list consistency; search debounce fires at most once per interval) and corresponding Testing Strategy rows. Updated the Project structure tree, Routing map (`?card=<id>` query param), and Responsive Layout section.
- Added Task 2.25 (Board Navigation Sidebar) and Task 2.27 (Global Search) to tasks.md, each with optional property/component tests (2.26, 2.28-2.29) and a shared checkpoint (2.30); updated Task 2.6's note to record Requirement 7.7's implementation (added after that task was first written) and updated the Task Dependency Graph with waves 25-27.
- Code changes this round are limited to Requirement 7.7 (already implemented and manually verified); Requirements 22-23 are requirements.md/design.md/tasks.md only — no Sidebar/Search component, hook, or Context code was written.

### Reason
- Per user request: a smoother, Trello/Pinterest-style hover micro-interaction on Columns (spec-first, then implemented and debugged live); then, separately, a persistent Trello-style Boards sidebar and a cross-board search bar that shows where each result was found (spec and design only, mirroring `task-management-backend` CHANGELOG V10's Requirement 18); then a request to bring tasks.md in line with both, which this entry also covers in one combined round since no further implementation happened between the three requests.

### Impact
- Affected requirements: Requirement 7.7 (new, under existing Requirement 7); Requirement 22 (new); Requirement 23 (new).
- Affected design: "Column Hover Zoom Effect (Requirement 7.7)" note under Column Management/Reordering; new "Board Navigation Sidebar (Requirement 22)" and "Global Search (Requirement 23)" sections; Correctness Properties 7-8; Project structure, Routing map, Responsive Layout updates.
- Affected implementation: `components/board-column/BoardColumn.tsx` (Requirement 7.7, implemented and verified). No implementation yet for Requirements 22-23.
- Affected implementation tasks: Task 2.6 updated with a resolution note; new Task 2.25 (Sidebar), Task 2.26 (optional test), Task 2.27 (Search), Tasks 2.28-2.29 (optional tests), Task 2.30 (checkpoint); Task Dependency Graph waves 25-27 added.

## V10 - 2026-11-23
### Changes
- Implemented Tasks 2.25 and 2.27 (Board Navigation Sidebar, Global Search) as real code, paired with the backend's Global Search implementation in the same round (`task-management-backend` CHANGELOG V11).
- Board Navigation Sidebar (Requirement 22): new `context/BoardSummaryContext.tsx` (`BoardSummaryProvider`/`useBoardSummary`, fetching `GET /api/boards` once per Session and exposing `upsertBoard`/`removeBoard`, plus a centralized `createBoard`); `hooks/useBoardDashboard.ts` rewritten as a thin wrapper over it (same public interface, so `app/boards/page.tsx` needed no change); `hooks/useBoardSettings.ts` now calls `upsertBoard`/`removeBoard` after a successful rename/delete; new `hooks/useBoardSidebar.ts` and `components/shared/BoardSidebar.tsx` (list + active-Board highlight via `useParams`, loading/error/empty states, its own "+ Create board" modal reusing `CreateBoardForm`, and a self-contained mobile collapse/toggle with a floating hamburger button — no `app/boards/layout.tsx` state needed for this).
- Global Search (Requirement 23): new `types/search.ts`; `hooks/useGlobalSearch.ts` (debounced-fetch state, outside-click/Escape-to-close, mirroring `useNotificationPolling`'s timer-cleanup shape); `context/SearchContext.tsx` (`SearchProvider`/`useSearch`); `components/shared/SearchBar.tsx` (owns the ref'd wrapper for outside-click detection) and `components/shared/SearchResultsPanel.tsx` (rendered as `SearchBar`'s child, four labeled result sections with per-type location text, loading/error-with-retry/no-results states); `hooks/useBoardViewController.ts` extended to read an optional `?card=<id>` query param once via `useSearchParams()` and open that Card's Detail View if it exists on the loaded Board.
- `app/boards/layout.tsx` now mounts `BoardSummaryProvider`/`SearchProvider` (alongside `AuthGuard`; `NotificationProvider` doesn't exist in code yet, so only these two are wrapped) and renders `SearchBar` in the top bar and `BoardSidebar` beside `<main>`.
- Updated tasks.md: Tasks 2.25, 2.27, and 2.30 marked complete with resolution notes (including the two small implementation adjustments from the design: `createBoard` centralized in `BoardSummaryContext`, and the mobile toggle self-contained in `BoardSidebar` rather than split into the layout); Tasks 2.26/2.28/2.29 (optional tests) remain unchecked — no test runner is configured in this project yet, same deferral as every prior optional task since Task 1.18.
- Verification: `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean (the new `useSearchParams()` call built with no Suspense-boundary warning). **Not verified by driving an actual browser** — no browser-automation tool was available in this session; checked instead via a running `task-management-backend` + `next dev` pair (confirmed both reachable and wired to each other) and by reading the compiled/rendered output for structural sanity. Flagged to the user as an explicit gap, same as Task 2.16's original rollout.

### Reason
- Per user request, to continue from V9's spec/task-list-only round into real, working code for the Board Navigation Sidebar and Global Search.

### Impact
- Affected requirements: none (already added in V9).
- Affected design: none (already added in V9).
- Affected implementation: `context/BoardSummaryContext.tsx` (new), `hooks/useBoardDashboard.ts` (rewritten), `hooks/useBoardSettings.ts`, `hooks/useBoardSidebar.ts` (new), `components/shared/BoardSidebar.tsx` (new), `types/search.ts` (new), `hooks/useGlobalSearch.ts` (new), `context/SearchContext.tsx` (new), `components/shared/SearchBar.tsx` (new), `components/shared/SearchResultsPanel.tsx` (new), `hooks/useBoardViewController.ts`, `app/boards/layout.tsx`.
- Affected tasks: Tasks 2.25, 2.27, 2.30 marked complete; Tasks 2.26, 2.28, 2.29 annotated as deferred (no test runner).

## V11 - 2026-11-23
### Changes
- Added Requirement 22.9 to requirements.md: the Board Navigation Sidebar now renders a minimize control (and a restore control reachable while minimized) at every viewport size, not only below the tablet breakpoint — so a desktop-sized User can also minimize it, independent of 22.8's breakpoint-based default-open/default-collapsed behavior.
- Updated design.md's "Responsive collapse and manual minimize (22.8, 22.9)" note (renamed from "Responsive collapse (22.8)"): both the minimize and restore controls live inside `BoardSidebar`/`useBoardSidebar` itself, not split into `app/boards/layout.tsx`; corrected the paragraph to match what Task 2.25 actually built (the reopen button is a floating button rendered by `BoardSidebar`, not a header button in the layout, and is no longer `md:hidden`).
- Implemented Requirement 22.9 in code: `components/shared/BoardSidebar.tsx` gained a "«" minimize button in its own header (calls the existing `close()`), and the floating reopen button's `md:hidden` class was removed so it is visible and functional at every viewport size while minimized. No new component, hook, or Context — both controls reuse `useBoardSidebar`'s existing `isOpen`/`toggle`/`close`.
- Updated tasks.md: Task 2.25's `_Requirements:_` line now includes `22.9`, with a follow-up resolution note describing this round's change.

### Reason
- Per user request: the Sidebar should be minimizable, not just open-by-default at desktop and collapsed-by-default on mobile — the original Requirement 22.8 only covered the breakpoint-driven default, not a User-initiated minimize at any size.

### Impact
- Affected requirements: Requirement 22.9 (new).
- Affected design: "Responsive collapse and manual minimize (22.8, 22.9)" note; Responsive Layout section's `BoardSidebar` bullet.
- Affected implementation: `components/shared/BoardSidebar.tsx`. `npx tsc --noEmit` and `npx eslint .` pass clean.
- Affected tasks: Task 2.25 updated (`_Requirements:_` line, new follow-up resolution note).

## V12 - 2026-11-23
### Changes
- Extended Requirement 12 (Label Management and Assignment) in requirements.md: 12.4 and 12.6 now also cover renaming/recoloring an existing Label (not just create/delete/assign/remove); 12.5 no longer references a separate "Label management panel" (removed) and instead scopes read-only rendering to the Card Detail View; three new criteria — 12.7 (fetch the Board's complete Label list on load, not only session-created ones), 12.8 (rename/recolor an existing Label via the popover's edit control, reflected everywhere it's displayed), and 12.9 (Label management renders only inside a Card Detail View popover; no board-level surface).
- Added a new "Label Management (Requirement 12)" section to design.md's Components and Interfaces, describing `CardLabelPicker`'s two-view popover (list view: search + per-Label toggle/edit; editor view: name/color form shared by create and edit), `BoardContext`'s new parallel `GET /api/boards/<id>/labels` fetch, and `useBoardDnd.updateLabel`'s optimistic-apply/revert shape (reusing the existing `applyConfirmedLabel` merge step). Updated the Project structure tree and Component→Hook table to replace `LabelPanel.tsx`/`useBoardLabels` with `CardLabelPicker.tsx`/`useCardLabelPicker`.
- Implemented the redesign in code: `context/BoardContext.tsx` now fetches the Board's Label list in parallel with the Board detail/member requests (fixing a known limitation this Context's own doc comment previously called out — `labels` no longer starts empty and stays limited to session-created ones); `utils/boardTransforms.ts` gained `optimisticallyUpdateLabel`; `hooks/useBoardDnd.ts` gained `updateLabel`; new `hooks/useCardLabelPicker.ts` and a fully rewritten `components/card-detail/CardLabelPicker.tsx` (the Trello-style popover: search, checkbox + colored bar + pencil-edit per Label, "Create a new label", and a name/color editor view reused for both create and edit); `components/card-detail/CardDetailView.tsx` now renders colored Label chips for every Role and mounts the new picker only for `owner`/`member`. Removed `components/board/LabelPanel.tsx` and `hooks/useBoardLabels.ts`, and the "Labels" toggle button/panel in `components/board/BoardView.tsx` plus its `isLabelPanelOpen`/`toggleLabelPanel` state in `hooks/useBoardViewController.ts` — Label management now lives only in the Card Detail View.
- Updated tasks.md: Task 2.10 annotated as superseded; new Task 2.31 (checked, with a resolution note) covers this round; Task Dependency Graph wave 28 added; a new Notes bullet points from 2.10 to 2.31.
- Paired with the backend's new `GET .../labels` (list) and `PATCH .../labels/<id>` (rename/recolor) endpoints, neither of which existed before this round (`task-management-backend` CHANGELOG V12).
- Verification: `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean. **Not verified by driving an actual browser** — no browser-automation tool was available in this session; checked instead via the running dev server's compile/HMR log (no runtime errors in the final state, after several expected transient errors mid-edit while the Board-level Label panel was being removed and the new popover wired in) and by confirming the backend endpoints it depends on pass their own integration tests.

### Reason
- Per user request: label a card (task) from within the Card Detail View, not from a separate board-level screen, with an interactive Trello-style picker (search, toggle, pencil-to-edit, create) for Labels that can be named and colored.

### Impact
- Affected requirements: Requirement 12.4, 12.5, 12.6 (text extended/corrected); 12.7, 12.8, 12.9 (new).
- Affected design: new "Label Management (Requirement 12)" section; Project structure tree; Component→Hook table.
- Affected implementation: `context/BoardContext.tsx`, `utils/boardTransforms.ts`, `hooks/useBoardDnd.ts`, `hooks/useCardLabelPicker.ts` (new), `components/card-detail/CardLabelPicker.tsx` (rewritten), `components/card-detail/CardDetailView.tsx`, `hooks/useBoardViewController.ts`, `components/board/BoardView.tsx`; removed `components/board/LabelPanel.tsx`, `hooks/useBoardLabels.ts`.
- Affected tasks: Task 2.10 annotated as superseded; new Task 2.31; Task Dependency Graph wave 28.

## V13 - 2026-11-23
### Changes
- Fixed a bug the user hit immediately after V12: toggling a Label in the new `CardLabelPicker` popover showed no checkmark and no chip, because `components/card-detail/CardDetailView.tsx` read the assigned-Label set off `card.label_ids` — `useCardDetail`'s own separate `GET .../cards/<id>` fetch — while `assignLabel`/`removeLabel` (`useBoardDnd`) only ever mutate `BoardContext`'s `columns`. The two were never the same object, so a toggle never became visible. Fixed by deriving `assignedLabelIds` from `findCard(columns, card.id)?.label_ids` (`BoardContext`'s live state), falling back to `card.label_ids` only if the Card isn't found there, and passing that to both the read-only chip list and `CardLabelPicker`.
- This bug predates V12 — the original `CardLabelPicker` (Task 2.10) read from the exact same wrong source — but had never been caught, since Label toggling had no prior manual verification pass before this round's redesign surfaced it.

### Reason
- Per user report, with a screenshot showing the popover's checkbox staying unchecked after clicking a Label.

### Impact
- Affected requirements: none (bugfix only; Requirement 12's behavior was already correctly specified).
- Affected design: none.
- Affected implementation: `components/card-detail/CardDetailView.tsx`. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.
- Affected tasks: Task 2.31's resolution note updated with a dated "Found and fixed" entry.

## V14 - 2026-11-23
### Changes
- Replaced the Board Navigation Sidebar's minimize/restore mechanism (Requirement 22.8, 22.9) with a width-transition rail, per a CSS snippet the user supplied as the reference pattern (`.sidebar { width: 180px; transition: width .2s ease } .sidebar.collapsed { width: 52px } .collapsed .nav-label { display: none }`). `components/shared/BoardSidebar.tsx` now always renders a single `<aside>` (no backdrop, slide-over, or floating reopen button at any viewport size); its own `width` animates between `16rem` (expanded) and `52px` (minimized) via `transition-[width] duration-200 ease-out`, and a "«"/"»" toggle inside its own header is reachable at both widths since the rail is never removed from the layout.
- While minimized, the header title, the "+ Create board" label, and each Board's name label are hidden with `hidden` (not faded), matching the snippet's instant `display: none` on `.nav-label`; each Board entry gained a small per-Board icon (its name's first letter) so every entry stays reachable at 52px, and `whitespace-nowrap` on each label stops it wrapping mid-transition.
- `hooks/useBoardSidebar.ts` dropped its now-unused `close` return value — `toggle`'s existing boolean flip already covers both minimize and restore, since there is no longer a separate overlay-dismiss action.

### Reason
- Per user request, with a reference CSS snippet showing the exact width-collapse pattern wanted, replacing the show/hide (full overlay below `md:`, nothing-at-all when minimized above it) approach from V10/V11.

### Impact
- Affected requirements: 22.8, 22.9 reworded to describe a minimized rail (always present, narrow) instead of a hidden/overlay Sidebar.
- Affected design: "Responsive collapse and manual minimize (22.8, 22.9)" note rewritten to describe the width-transition rail.
- Affected implementation: `components/shared/BoardSidebar.tsx`, `hooks/useBoardSidebar.ts`. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.
- Affected tasks: Task 2.25's resolution notes gained a second "second follow-up" dated entry.

## V15 - 2026-11-23
### Changes
- Added Requirement 12.10: a Card's assigned Labels are now also shown as compact colored bars on that Card's entry in the Board view, not only inside the Card Detail View. `components/card-item/CardItem.tsx` resolves `card.label_ids` against `BoardContext.labels` and renders each as a small colored bar (no name) above the Card's title, matching Trello's board-view Label style; `CardDetailView`'s own full name+color chips are unchanged.
- No new hook or fetch: `card.label_ids` and `BoardContext.labels` were already both live state read elsewhere, so a Label toggled via `CardLabelPicker` (which mutates the same `BoardContext.columns`) appears on the Card immediately on the next render.

### Reason
- Per user request, with a mockup of a Card showing no Label indicator at all, asking for the Label's color to also appear on the Card itself.

### Impact
- Affected requirements: 12.10 (new).
- Affected design: "Label Management (Requirement 12)" section — new `CardItem` row and a paragraph describing its rendering.
- Affected implementation: `components/card-item/CardItem.tsx`. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.
- Affected tasks: Task 2.31 gained a dated "Extended" resolution note.

## V16 - 2026-11-23
### Changes
- Restyled the Board Navigation Sidebar to match a reference screenshot the user supplied (icon+label nav rows, a boxed chevron toggle button) — a visual change only, no new requirement or behavior. `components/shared/BoardSidebar.tsx` gained three local inline-SVG icons (`ChevronIcon`, `BoardIcon`, `PlusIcon` — no icon package is installed in this project): the "«"/"»" text-glyph toggle became a `h-9 w-9` boxed button with a `ChevronIcon` that flips left/right; each Board's per-initial circle avatar became a fixed `BoardIcon` shared by every row (one glyph per row-type, matching the reference rather than distinguishing Boards individually); the small square "+" button became a full "Create board" icon+label row appended to the bottom of the Board list. Row text/padding/gap sizes were bumped to match the reference's larger, airier rows.
- The 52px minimized rail, the width transition, and the expand/collapse logic (`useBoardSidebar`) are unchanged — only the rows' and toggle's markup/classes changed.

### Reason
- Per user request, with a reference screenshot of a "Menu" sidebar (Dashboard/Boards/Settings rows with icons, a boxed chevron collapse button) asking for the same icon-row look.

### Impact
- Affected requirements: none (visual restyle; Requirement 22's behavior is unchanged).
- Affected design: "Board Navigation Sidebar (Requirement 22)" section — added a paragraph describing the icon-row/boxed-chevron styling and its local SVG icons.
- Affected implementation: `components/shared/BoardSidebar.tsx`. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.
- Affected tasks: Task 2.25 gained a third dated follow-up resolution note.

## V17 - 2026-11-23
### Changes
- Added Requirement 24 (Board Filtering) to requirements.md: a Filter Bar on the Board page, reachable by every Role, with three independent, multi-select categories — Member ("No member", "Assigned to me", plus one option per Board member), Due Date ("Overdue", "Due today", "Due this week", "No due date"), and Label (one option per Board Label) — combined as AND across categories and OR within a category, applied entirely client-side with no backend request, resetting per Board navigation, and never making a filtered-out Card draggable.
- Added Requirement 25 (Due Date Reminder) to requirements.md: a Reminder control in the Card Detail View (disabled without a due date) offering "None"/"1 day before"/"2 days before"/"1 week before"/"Custom…" (1-90 days), optimistically updating the Card's Reminder Lead Time on change, read-only for `viewer`, and reset to "None" whenever the Card's due date is cleared.
- Added Glossary terms `Filter Bar`, `Active Filter`, `Reminder Lead Time`.
- Added a "Pending dependency" note to design.md's Overview: `types/board.ts`'s `CardSummary` is missing `due_date`/`assignee_id` (the latter already dump-only on the backend's `CardSummarySchema` for Requirement 20 but never added to this spec's own type or consumed by `CardItem`) — both are needed for Requirement 24's filtering and are added by `task-management-backend` CHANGELOG V13's new Requirement 3.10; `reminder_lead_time_days` (Requirement 25) arrives the same way via that round's Requirement 19.
- Added design.md sections "Board Filtering (Requirement 24)" (`BoardFilterBar`/`useBoardFilters`: the `BoardFilterSelection`/`isCardVisible` predicate, where filtering is applied in `useBoardViewController`/`BoardColumn` without a new hook in `BoardColumn` itself, and why a hidden Card is non-draggable "for free") and "Due Date Reminder (Requirement 25)" (folded into the existing `CardDetailView`/`useCardDetailForm` edit-mode form rather than a separate always-live picker like `AssigneePicker`, since Reminder Lead Time is coupled to the still-unsaved `due_date` draft by the backend's own cascade-clear rule — `resolveReminderDays()`, the preset-to-days mapping, and the custom-input validation). Updated the Project structure tree (`components/board/BoardFilterBar.tsx`, `hooks/useBoardFilters.ts`, `types/filters.ts`; `useCardDetailForm`'s comment), the Component → Hook table, the Error Handling & Toast Mapping table's `VALIDATION_ERROR` row, Responsive Layout, and added Correctness Properties 9-10 with matching Testing Strategy coverage. Corrected the Overview's "implementing Requirements 1-18" to "1-25" (stale since V9 added Requirements 19-21).
- This is a design-only version, mirroring Requirement 18/20/21's V7/V8/V10/V11 splits: requirements.md and design.md are updated; tasks.md and the actual component/hook/type code are deliberately not yet written, per the user's explicit request to revise the spec and design first. Paired with `task-management-backend` CHANGELOG V13 in the same round.

### Reason
- Per user request: as a board member, be able to filter a board by member (no member / assigned to me / specific members), due date (including overdue), and label; and set a due-date reminder from a dropdown (1 day before, 2 days before, 1 week before, or custom) — asked to revise the spec and design for both features before any implementation.

### Impact
- Affected requirements: Requirement 24 (new); Requirement 25 (new); `Filter Bar`, `Active Filter`, `Reminder Lead Time` Glossary terms (new).
- Affected design: Overview (new "Pending dependency" note, corrected Requirements range); new "Board Filtering (Requirement 24)" and "Due Date Reminder (Requirement 25)" sections; Project structure tree; Component → Hook table; Error Handling & Toast Mapping table; Responsive Layout; Correctness Properties 9-10; Testing Strategy table.
- Affected implementation: none yet — no component, hook, type, or test code was written this round.
- Affected tasks: none yet — tasks.md intentionally not updated this round, per the user's explicit request to stop at spec and design.

## V18 - 2026-11-24
### Changes
- Added Requirement 9.8 to requirements.md: a Card's non-null due date SHALL render as a label on that Card's Board-view entry (the Column's Card list), mirroring how 12.10 renders Labels there.
- Added a "Due Date on the Board-view Card entry (Requirement 9.8)" paragraph to design.md's Card Management section, and narrowed the Overview's "Pending dependency" note and the Board Filtering section's "Prerequisite" paragraph to reflect that only the `due_date` half of that dependency is now resolved — `assignee_id` and Requirement 24/25 themselves remain unimplemented.
- Implemented Task 2.32: `types/board.ts`'s `CardSummary` gained `due_date: string | null`; `hooks/useBoardDnd.ts`'s `createCard` optimistic placeholder and `utils/boardTransforms.ts`'s `confirmedCardFields` now carry it through Card create/update; `components/card-item/CardItem.tsx` renders `Due {card.due_date}` next to the Staleness badge when set.

### Reason
- Per user request: show a Card's due date on its Board-view card entry, not only in the Card Detail View — paired with `task-management-backend` CHANGELOG V14, which added the `due_date` field to `CardSummarySchema` that this relies on.

### Impact
- Affected requirements: Requirement 9.8 (new).
- Affected design: Overview ("Pending dependency" note narrowed); new "Due Date on the Board-view Card entry (Requirement 9.8)" paragraph; Board Filtering (Requirement 24) section's "Prerequisite" paragraph (narrowed to `assignee_id` only).
- Affected implementation: `types/board.ts`, `hooks/useBoardDnd.ts`, `utils/boardTransforms.ts`, `components/card-item/CardItem.tsx`. `npx tsc --noEmit` passes clean.
- Affected tasks: Task 2.32 (new, complete); dependency-graph wave 29 (new).

## V19 - 2026-11-24
### Changes
- Restyled the Requirement 9.8 due-date label on `CardItem`'s Board-view entry: moved from inline in the Staleness-badge/comment-count row to its own line directly below the title, and shrunk its text from `text-xs` to `text-[10px]` so it reads as a secondary detail under the title rather than matching the row below it.
- Updated design.md's "Due Date on the Board-view Card entry (Requirement 9.8)" paragraph to describe this layout instead of the original inline placement; appended a dated follow-up note to tasks.md Task 2.32 rather than opening a new task, per the same pattern used for the Board Navigation Sidebar restyle (Task 2.25's follow-up notes).

### Reason
- Per user request: the due date wasn't visually prominent enough grouped in with the Staleness badge and comment count; moving it under the title with a smaller font sets it apart as its own line.

### Impact
- Affected requirements: none (visual restyle; Requirement 9.8's behavior — rendering the due date when set, nothing when not — is unchanged).
- Affected design: "Due Date on the Board-view Card entry (Requirement 9.8)" paragraph (layout/sizing description updated).
- Affected implementation: `components/card-item/CardItem.tsx`. `npx tsc --noEmit` and `npx eslint .` pass clean.
- Affected tasks: Task 2.32 gained a dated follow-up resolution note.

## V20 - 2026-11-27
### Changes
- Added Requirement 26 (User Profile Page) to requirements.md: an authenticated User can view and update their `name`/`email` on a dedicated `/profile` page, pre-populated from `AuthContext`; a duplicate-email conflict shows inline on the `email` field; no password field is rendered on this page; an "Edit Profile" link is added to the existing Account Menu; the route is Protected like every other non-auth page.
- Added the "User Profile Page (Requirement 26)" design.md section: `app/profile/page.tsx` (top-level route, not nested under `app/boards/`, since the Board Navigation Sidebar is scoped to `/boards/*` only) + `components/account/ProfileForm.tsx` + `useProfileForm`; a new `AuthContext.updateUser(nextUser)` primitive (distinct from `login`, which also requires a new token) that updates the Session's `user` while leaving `token` untouched; a new `UserMenu` item. Updated the Routing map (new `/profile` row), Error Handling & Toast Mapping table (`VALIDATION_ERROR`/`CONFLICT` rows extended with R26 citations), Property 4 (client/backend validation-bounds parity, extended to cover profile `name`/`email`), and the Project structure tree (new `app/profile/`, `components/account/` — the latter previously undocumented even for the pre-existing `ChangePasswordForm.tsx` — `hooks/useProfileForm.ts`).
- Added Tasks 2.43-2.45 to tasks.md: the `AuthContext`/`useAuth`/`useProfileForm`/`ProfileForm`/page/`UserMenu` implementation (2.43), an optional component test (2.44), and a checkpoint (2.45). Added a Notes bullet.
- This is a requirements.md + design.md + tasks.md round, all three together, per the user's explicit request to update the spec before any implementation. No code or test changes made.

### Reason
- Per user request, following an audit against the original project brief that found the `/profile` page (and its backend counterpart, `GET`/`PATCH /api/users/me`) was entirely missing — no route, component, or hook existed for it anywhere in the codebase. Paired with `task-management-backend` CHANGELOG V18 in the same round, which specs the backend endpoint this page calls. The user asked to update both specs first, stopping before implementation so they can be reviewed before any code is written.

### Impact
- Affected requirements: Requirement 26 (new).
- Affected design: new "User Profile Page (Requirement 26)" section under Components and Interfaces; Routing map (new row); State Management → `AuthContext` (new `updateUser` primitive); Error Handling & Toast Mapping table (`VALIDATION_ERROR`/`CONFLICT` rows extended); Correctness Properties → Property 4 (extended); Project structure tree (`app/profile/`, `components/account/`, `hooks/useProfileForm.ts` added).
- Affected implementation: none yet — no code or test changes made this round.
- Affected tasks: new Tasks 2.43-2.45; Notes section updated.

## V21 - 2026-11-27
### Changes
- Added Requirement 27 (My Tasks Page) to requirements.md: an authenticated User can navigate to `/my-tasks` to see every Card assigned to them, grouped by Board, with Loading/Error/empty states, Card selection reusing the existing Search Result navigation convention, a link from the Board Navigation Sidebar, and the usual Protected Route redirect.
- Added the "My Tasks Page (Requirement 27)" design.md section: `app/my-tasks/page.tsx` + `components/my-tasks/MyTasksList.tsx` + `useMyTasks`, calling the new `GET /api/cards/mine` (`task-management-backend` Requirement 22, added in that spec's CHANGELOG V20 in the same round); grouping the backend's flat per-Card response by `board_id` client-side. Added a "My Tasks link" paragraph to the existing Board Navigation Sidebar (Requirement 22) section. Updated the Routing map (new `/my-tasks` row) and Project structure tree (`app/my-tasks/`, `components/my-tasks/`, `hooks/useMyTasks.ts`).
- Also added `BaseBadge` (`components/shared/BaseBadge.tsx`) as a design/implementation-only addition (no new Requirement): `CardDetailView`'s Label chip (Requirement 12.10) repeated its own pill styling inline instead of using a shared primitive, which is exactly what `frontend.md`'s "No one-off reimplementations of shared primitives" rule flags — found while auditing the original project brief's "Shared Components" list (which named a generic `BaseBadge` with color variants) against this codebase, where no such component existed at all. Documented in the Label Management (Requirement 12) design section and the Project structure tree.
- Added Tasks 2.46-2.48 to tasks.md for Requirement 27, and Task 2.49 for the `BaseBadge` extraction. Added two Notes bullets.
- This is a requirements.md + design.md + tasks.md round, all three together, per the user's explicit request to update the spec before any implementation. No code or test changes made.

### Reason
- Per user request, following the same project-brief audit that surfaced Requirements 21/26 (profile) and the backend's notification-pagination gap: the original brief asked for a `/my-tasks` page and a generic `BaseBadge` shared component, and neither existed anywhere in this spec or codebase. Paired with `task-management-backend` CHANGELOG V20, which specs the `GET /api/cards/mine` endpoint this page calls (no such cross-Board Card query existed on the backend either). The user asked to update the spec first, stopping before implementation.

### Impact
- Affected requirements: Requirement 27 (new).
- Affected design: new "My Tasks Page (Requirement 27)" section under Components and Interfaces; Board Navigation Sidebar section (new "My Tasks link" paragraph); Label Management section (new `BaseBadge` paragraph); Routing map (new row); Project structure tree (`app/my-tasks/`, `components/my-tasks/`, `components/shared/BaseBadge.tsx`, `hooks/useMyTasks.ts`).
- Affected implementation: none yet — no code or test changes made this round.
- Affected tasks: new Tasks 2.46-2.49; Notes section updated.

## V22 - 2026-11-27
### Changes
- Implemented Tasks 2.43, 2.45, 2.46, 2.48, and 2.49 (every non-optional subtask of V20-V21's Tasks 2.43/2.46/2.49) as real code — Requirement 26 (User Profile Page) and Requirement 27 (My Tasks Page) are now live pages, and `BaseBadge` now backs the Card Detail Label chip. Tasks 2.44 and 2.47 (optional component tests) were not implemented, per the standing deferral since Task 1.18 (no test runner configured in this project).
- User Profile (Requirement 26): `AuthContext.updateUser` added to `context/AuthContext.tsx`; `useAuth.updateProfile` added to `hooks/useAuth.ts`; new `hooks/useProfileForm.ts`, `components/account/ProfileForm.tsx`, `app/profile/page.tsx`; `components/shared/UserMenu.tsx`'s usage in `app/boards/layout.tsx` gained an "Edit Profile" item navigating to `/profile` (wired directly there via `useRouter`, not added to `useAuthGuard`, since it's a single-line navigation with no state of its own).
- My Tasks (Requirement 27): new `types/myTasks.ts` (`MyTaskCard`), `hooks/useMyTasks.ts`, `components/my-tasks/MyTasksList.tsx`, `app/my-tasks/page.tsx`; `components/shared/BoardSidebar.tsx` gained a fixed "My Tasks" link above the Board list. One naming deviation from tasks.md's own description: `useMyTasks` returns `{ groups, isLoading, error, refetch }`, matching `useBoardDashboard`'s existing shape, rather than the `{ cardsByBoard, status }` shape the task description used — chosen for consistency with every other list-fetching hook in this codebase.
- `BaseBadge` (Requirement 12.10): new `components/shared/BaseBadge.tsx`; `components/card-detail/CardDetailView.tsx`'s inline Label-chip `<span>` replaced with it, no visual change.
- `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean; the build's route list confirms `/profile` and `/my-tasks` are registered. **Not verified by driving an actual browser against a live backend**: the only process listening on the backend's dev port (5050) during this round was a pre-existing process that predated this session's backend changes (started independently, not by this session), so a live round-trip through `PATCH /api/users/me`/`GET /api/cards/mine` was not exercised end-to-end through the browser — `task-management-backend`'s own Tasks 32.3/36.4 route tests (CHANGELOG V22) cover that side via `pytest`.

### Reason
- Per user request, to implement Tasks 2.43-2.49, whose requirements.md/design.md/tasks.md were added across V20-V21, paired with `task-management-backend` CHANGELOG V22's implementation of the `GET`/`PATCH /api/users/me` and `GET /api/cards/mine` endpoints these pages call.

### Impact
- Affected requirements: none (already added in V20-V21).
- Affected design: none (already added in V20-V21).
- Affected implementation: `context/AuthContext.tsx`, `hooks/useAuth.ts`, `hooks/useProfileForm.ts` (new), `components/account/ProfileForm.tsx` (new), `app/profile/page.tsx` (new), `components/shared/UserMenu.tsx` usage in `app/boards/layout.tsx`, `types/myTasks.ts` (new), `hooks/useMyTasks.ts` (new), `components/my-tasks/MyTasksList.tsx` (new), `app/my-tasks/page.tsx` (new), `components/shared/BoardSidebar.tsx`, `components/shared/BaseBadge.tsx` (new), `components/card-detail/CardDetailView.tsx`.
- Affected tasks: Tasks 2.43, 2.45, 2.46, 2.48, 2.49 marked complete, each with a resolution note; Tasks 2.44, 2.47 remain unchecked (optional, no test runner).

## V23 - 2026-11-27
### Changes
- Widened Requirement 22.1 (Board Navigation Sidebar) and its Glossary definition: the Sidebar now renders on every protected page — every `/boards/*` page, plus `/profile` and `/my-tasks` — not only `/boards/*`.
- Extracted `app/boards/layout.tsx`'s header/Sidebar/route-guard/providers (`BoardSummaryProvider`/`SearchProvider`/`NotificationProvider`) into a new shared `components/shared/AppShell.tsx`; `app/boards/layout.tsx` is now a thin wrapper around it. `app/profile/page.tsx` and `app/my-tasks/page.tsx` now call `AppShell` directly (wrapping their own content as `children`) instead of rendering their own minimal header + bare `useAuthGuard()` call + a "Back to Boards" link, since Next.js's file-based layout nesting has no way to share `app/boards/layout.tsx` with routes outside `app/boards/`.
- `hooks/useMyTasks.ts`'s `fetchMyTasks` now skips its `GET /api/cards/mine` request entirely while `token` is `null`, since `useMyTasks` is called directly inside `MyTasksPage` — one level outside `AppShell`'s own guard, which only gates its `children` prop, not the page component calling it — so without this check an unauthenticated visit (or the brief pre-hydration window) would fire a request `AuthContext`'s global 401 handler would reject anyway.
- Updated design.md: the "User Profile Page"/"My Tasks Page" sections' prose (no longer claims these routes skip the Sidebar); the "Board Navigation Sidebar" section's component table and two prose paragraphs (now cite `AppShell` instead of `app/boards/layout.tsx` as the Sidebar's/`BoardSummaryProvider`'s mount point); the Project structure tree (new `AppShell.tsx` entry, `app/boards/layout.tsx`'s comment updated).
- Added dated follow-up notes to Tasks 2.25, 2.43, and 2.46 in tasks.md, per the same pattern used for the Sidebar's three earlier restyle follow-ups.

### Reason
- Per direct user feedback on a screenshot of `/my-tasks` (`localhost:3000/my-tasks`) showing only the page's own bare "Back to boards" link and content, with no header, search bar, notification bell, account menu, or Board Navigation Sidebar — breaking the navigation continuity every `/boards/*` page has. The user asked for the header and Sidebar to also appear on this page; the same reasoning extends to `/profile`, which had the identical gap.

### Impact
- Affected requirements: Requirement 22.1 (wording widened, no new behavior beyond what it now additionally requires on `/profile`/`/my-tasks`); "Board Navigation Sidebar" Glossary term (wording widened).
- Affected design: "User Profile Page"/"My Tasks Page" sections (prose corrected); "Board Navigation Sidebar" section (component table, two prose paragraphs); Project structure tree.
- Affected implementation: `components/shared/AppShell.tsx` (new), `app/boards/layout.tsx`, `app/profile/page.tsx`, `app/my-tasks/page.tsx`, `hooks/useMyTasks.ts`. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean; `/boards`, `/boards/[boardId]`, `/profile`, `/my-tasks` all confirmed in the build's route list. **Not verified by driving an actual browser** — the user's own screenshot was the only browser-rendered evidence available this round; no browser-automation tool was available in this session to confirm the fix visually.
- Affected tasks: dated follow-up notes added to Tasks 2.25, 2.43, 2.46.

## V24 - 2026-11-27
### Changes
- Moved the Board Dashboard from `app/boards/page.tsx` to `app/page.tsx`, so `/` renders it directly instead of the original `create-next-app` boilerplate; `app/boards/page.tsx` is now a Server Component calling `redirect("/")` for legacy/bookmarked links (`/boards/[boardId]` is unaffected — individual Board pages still live there).
- Updated every hardcoded post-auth navigation target from `/boards` to `/`: `useLoginForm`, `useRegisterForm`, `useGuestRedirect` (already-authenticated User visiting `/login`/`/register`), `useBoardSettings` (post-delete navigation), and `AppShell`'s logo link.
- Fixed a bug caught by `npx next build` (not `tsc`/`eslint`, since it's a runtime tree-shape issue, not a type error): `useBoardDashboard` reads `BoardSummaryContext`, which `AppShell` only provides to its own `children`; calling it directly in the page component — an ancestor of `AppShell` in the render tree, not a descendant of its internal `BoardSummaryProvider` — threw `"useBoardSummary must be used within a BoardSummaryProvider"` during static generation. Fixed by splitting the hook call into a small `DashboardContent` child component rendered as `AppShell`'s `children`, the same rule any future page needing `BoardSummaryContext`/`SearchContext`/`NotificationContext` must follow.
- Updated design.md: Routing map (new `/` row for the Dashboard, `/boards` row now describes the redirect); the "Rendering model" section's file list; the "Board Dashboard" section (new paragraph describing the move and the Context-scoping bug/fix); the Board Navigation Sidebar section's `useParams` paragraph (added `/` to the list of routes with no `boardId`); the "My Tasks Page" section's cross-reference; Project structure tree.
- Added a dated follow-up note to Task 2.4 in tasks.md covering the whole change.

### Reason
- Per direct user request, after a discussion of three options for the "`/` still shows Next.js boilerplate instead of a Dashboard" gap (audited in an earlier round): (1) redirect `/` to `/boards`, (2) move the Dashboard's content to render at `/` directly and redirect `/boards` back to it, or (3) a true Server Component Dashboard at `/`, which the discussion established would require rearchitecting authentication from `localStorage` to an `httpOnly` cookie (a much larger, separate change). The user chose option (2).

### Impact
- Affected requirements: none (Requirement 4 describes the Board Dashboard's behavior, not its URL; no path is named in its Acceptance Criteria).
- Affected design: Routing map; "Rendering model" section; "Board Dashboard" section (new paragraph); Board Navigation Sidebar section (one paragraph); My Tasks Page section (one cross-reference); Project structure tree.
- Affected implementation: `app/page.tsx` (now the Dashboard), `app/boards/page.tsx` (now a redirect), `hooks/useLoginForm.ts`, `hooks/useRegisterForm.ts`, `hooks/useGuestRedirect.ts`, `hooks/useBoardSettings.ts`, `components/shared/AppShell.tsx`. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean; the build's route list confirms `/` renders the Dashboard and `/boards` redirects. **Not verified by driving an actual browser** — no browser-automation tool was available in this session.
- Affected tasks: dated follow-up note added to Task 2.4.

## V25 - 2026-11-30
### Changes
- `hooks/useAuth.ts`: `changePassword` now calls `PATCH /api/users/password` instead of `PATCH /api/auth/password`; `register`/`login` are unchanged (same paths, now served by the backend's new `auth` blueprint instead of its `users` blueprint — transparent to this frontend). Updated the module docstring's endpoint list to match.
- Updated design.md's Account Menu and Password Change section (Requirement 19): the `ChangePasswordForm`/`useAuth.changePassword` table row and the prose paragraph both now say `PATCH /api/users/password`.
- Added a dated follow-up note to Task 2.17 in tasks.md.

### Reason
- `task-management-backend` CHANGELOG V24 split its `users` blueprint per `backend.md` §1 (one independent Blueprint per feature) into a new `auth` blueprint (register/login) and a trimmed `users` blueprint (password change, profile), moving `change_password` from `/api/auth/password` to `/api/users/password` in the process. This frontend is a live consumer of that endpoint, so its call site needed updating in the same round to keep the Change Password feature working.

### Impact
- Affected requirements: none (Requirement 19 describes password-change behavior, not its URL; no path is named in its Acceptance Criteria).
- Affected design: "Account Menu and Password Change (Requirement 19)" section — table row and prose paragraph.
- Affected implementation: `hooks/useAuth.ts`. No UI, validation, or error-handling change — `ChangePasswordForm` and `useChangePasswordForm` are untouched.
- Affected tasks: dated follow-up note added to Task 2.17.
