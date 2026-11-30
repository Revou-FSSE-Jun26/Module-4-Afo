# Implementation Plan: Task Management Frontend

## Overview

This plan builds the frontend in two ordered phases, per the approved order: **(1) the React Context / state layer, with `AuthContext` first, then (2) the Next.js pages and components** that consume that state. Every page and component in Phase 2 reads session, board, or toast state through a hook backed by a Context from Phase 1 — `AuthGuard`, `BoardView`, and every form need `useAuth`/`useBoard`/`useToast` to exist and work before they can be built against, so building the state layer first (rather than interleaving it with pages) avoids stubbing hooks twice. Within Phase 1, `AuthContext` comes before `BoardContext`/`ToastContext` because `useBoard`'s `apiRequest` calls need a token source, and the global 401 handler (Requirement 2.6) that every other hook relies on is wired through `AuthContext`. Within Phase 2, pages are built in the same dependency order as the requirements and the routing map: auth pages → route protection → Board Dashboard → Board page shell/settings/membership → Columns/Cards/drag-and-drop → Card Detail View (labels/comments/attachments/staleness) → cross-cutting responsive/role/error-toast polish.

Each task references the `task-management-frontend` `requirements.md` acceptance criteria it implements and the `design.md` section it follows. Optional test tasks (marked `[ ]*`) implement the Correctness Properties and Testing Strategy entries from `design.md`.

## Tasks

- [x] 1. React Context / state layer (`AuthContext` first)
  - [x] 1.1 Initialize the Next.js project and shared directory structure
    - Create `frontend/` at the repository root (sibling to the existing Flask `app/`) as its own Next.js (App Router, TypeScript) project; install Tailwind CSS and `@dnd-kit/core`/`@dnd-kit/sortable`; create the `app/`, `components/`, `hooks/`, `context/`, `types/`, `utils/` directories per the design
    - _Requirements: N/A (project setup)_
    - _Design: Architecture → Technology stack; Project structure_

  - [x] 1.2 Define shared TypeScript types
    - `types/api.ts` (`ApiErrorShape`, `ApiError`), `types/auth.ts`, `types/board.ts`, `types/column.ts`, `types/card.ts`, `types/label.ts`, `types/comment.ts`, `types/attachment.ts`, `types/membership.ts`, mirroring the backend's response schemas (`UserResponseSchema`, `BoardResponseSchema`/`BoardDetailResponseSchema`, `ColumnResponseSchema`, `CardResponseSchema`, `LabelResponseSchema`, `CommentResponseSchema`, `AttachmentResponseSchema`, `MembershipResponseSchema`)
    - _Requirements: N/A (project setup)_
    - _Design: Architecture → Project structure_

  - [x] 1.3 Implement `utils/apiClient.ts`
    - `apiRequest<T>()` wrapping `fetch`: attaches `Authorization: Bearer <token>` when a token is given, unwraps `{data}`/`{error}`, throws `ApiError` on a non-2xx response, supports a `FormData` body for Attachment uploads; `registerUnauthorizedHandler()` module-level setter invoked whenever `error.code === "AUTHENTICATION_REQUIRED"`
    - _Requirements: 3.4_
    - _Design: Architecture → API client layer_

  - [x] 1.4 Implement `utils/errorMessages.ts`
    - `getErrorMessage(err: ApiError)` and `getErrorFields(err: ApiError)` implementing the Error Handling & Toast Mapping table (one branch per backend `error.code`, plus a generic fallback)
    - _Requirements: 18.4_
    - _Design: Error Handling & Toast Mapping_

  - [x] 1.5 Implement `utils/permissions.ts`
    - `canEditBoard`, `canManageMembers`, `canEditContent` pure predicates over a `Role | null`, per the Role derivation section's permission matrix
    - _Requirements: 16.1_
    - _Design: Role derivation_

  - [x] 1.6 Implement `utils/dateUtils.ts`
    - Pure formatter turning a backend-supplied `days_in_column` string into a human-readable elapsed-time label, with no client-side recomputation of elapsed time
    - _Requirements: 15.2, 15.3_
    - _Design: Correctness Properties → Property 3_

  - [x] 1.7 Implement `AuthContext`/`AuthProvider`
    - `user`, `token`, `isHydrating`, `login()`, `logout()`; on mount, reads `localStorage["revotask_session"]`, decodes the stored JWT's `exp` claim (`decodeExpiry`, no signature verification) to decide whether to hydrate or clear the session; registers itself as `apiClient`'s 401 handler, calling `logout()` and redirecting to `/login`
    - _Requirements: 2.1, 2.4, 2.5, 2.6, 3.1, 3.4_
    - _Design: State Management → `AuthContext`; Session persistence and token expiry_

  - [x] 1.8 Implement `useAuth` and the register/login request functions
    - `useAuth()` hook exposing `AuthContext`'s value; `register(data)`/`login(data)` functions calling `apiRequest` against `POST /api/auth/register`/`POST /api/auth/login` and, on login success, calling `AuthContext.login()`
    - _Requirements: 1.1, 2.1_
    - _Design: Components and Interfaces → Auth_

  - [ ]* 1.9 Write unit tests for session hydration and expiry handling
    - Cases: valid non-expired stored session hydrates; absent/unparsable/expired stored session clears and leaves the user unauthenticated; a 401 from any `apiRequest` call triggers `logout()`
    - _Requirements: 2.4, 2.5, 2.6_

  - [x] 1.10 Implement `ToastContext`/`ToastProvider` and `useToast`
    - Queue of `{id, type: "success" | "error", message}`; `show(type, message)`; auto-dismiss after a fixed duration
    - _Requirements: 18.3_
    - _Design: State Management → `ToastContext`_

  - [x] 1.11 Implement `BoardContext`/`BoardProvider` and `useBoard`
    - `useBoard(boardId)` fetches `GET /api/boards/<id>` and `GET /api/boards/<id>/members` in parallel on mount, derives `myRole` by matching the current User's id against the member list, and exposes Columns (with nested Cards and each item's `version`), `myRole`, and loading/error state
    - _Requirements: 16.2_
    - _Design: Role derivation_

  - [x] 1.12 Implement `useBoardDashboard`
    - Fetches `GET /api/boards` on mount; exposes `createBoard(name)` calling `POST /api/boards` and appending the result; exposes loading/error/empty state
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_
    - _Design: Components and Interfaces → Board Dashboard_

  - [x] 1.13 Implement `useBoardDnd` mutation methods with Optimistic Updates
    - `reorderColumn`, `moveCard`, `createColumn`, `renameColumn`, `deleteColumn`, `createCard`, `updateCard`, `deleteCard`, `assignLabel`, `removeLabel`, `createLabel`, `deleteLabel` — each applies its optimistic state transform immediately, calls the matching backend endpoint (sending each item's held `version` for reorder/move), reverts to the pre-update snapshot and calls `showToast("error", ...)` on failure, and triggers a Board re-fetch on a `STALE_POSITION` conflict
    - _Requirements: 7.1, 7.2, 7.3, 7.6, 8.1, 8.2, 8.3, 9.1, 9.3, 9.4, 9.7, 10.1, 10.2, 10.3, 10.4, 11.5, 12.1, 12.2, 12.3, 12.6_
    - _Design: State Management → `BoardContext` and `useBoardDnd` — Optimistic Updates_

  - [ ]* 1.14 Write property test for Property 1: optimistic rollback restores exact prior state
    - **Property 1** — for any Board state and any `useBoardDnd` mutation whose request fails, or whose drag gesture is cancelled before a request is sent, the state after the revert handler runs is deep-equal to the state immediately before the optimistic update
    - **Validates: Requirements 7.6, 8.3, 9.7, 10.3, 11.5, 12.6**

  - [x] 1.15 Implement `useCardDetail`
    - Fetches a Card's detail, Comments (`GET .../comments`), and Attachments (`GET .../attachments`) on open; exposes `addComment`, `deleteComment`, `addAttachment` (multipart `FormData`), `deleteAttachment`, each following a fetch-then-append/remove-on-success, revert-and-toast-on-failure pattern (Comments/Attachments have no drag-and-drop or reorder semantics, so there is no optimistic-update step before the request settles). Card field editing, deletion, and Label assignment are **not** reimplemented here — `CardDetailView` and `CardLabelPicker` (Tasks 2.9, 2.10) call `useBoardDnd`'s `updateCard`/`deleteCard`/`assignLabel`/`removeLabel` (Task 1.13) directly, since that Board-scoped state is the single source of truth for a Card's fields and Labels
    - _Requirements: 9.2, 13.1, 13.2, 13.4, 13.6, 14.1, 14.2, 14.5, 14.6_
    - _Design: Components and Interfaces → Card Detail View sections; State Management_

  - [ ]* 1.16 Write property test for Property 2: role-to-control visibility matrix
    - **Property 2** — for any Role and any mutating control covered by Requirements 5-14, `permissions.ts`'s predicate for that control returns `true` if and only if the Requirement's stated Role list includes that Role
    - **Validates: Requirements 5.2, 6.7, 7.4, 8.4, 9.5, 10.5, 12.5, 16.1**

  - [ ]* 1.17 Write property test for Property 4: client-side validation agrees with backend schema bounds
    - **Property 4** — for every client-side form validator (registration, login, Board/Column/Card/Label/Comment name/title/body bounds, Attachment size/filename length), an input it accepts is also accepted by the corresponding backend Marshmallow constraint, and an input it rejects is also rejected server-side
    - **Validates: Requirements 1.2, 4.6, 7.5, 9.6, 12.4, 13.5, 14.3**

  - [x] 1.18 Checkpoint - ensure the state-layer (Context/hook) unit and property tests pass
    - Ensure all tests pass, ask the user if questions arise, before starting any Next.js page or component work.
    - Resolved 2026-11-14: required hooks/Contexts (1.1-1.13, 1.15) are implemented, type-check (`tsc --noEmit`) and lint (`eslint`) clean. No test runner is configured yet, so the optional property/unit tests (1.9, 1.14, 1.16, 1.17) are deferred by the user's explicit choice rather than completed; proceeding to Phase 2 on that basis.

- [x] 2. Next.js pages and components
  - [x] 2.1 Implement the shared `Base*` components and root layout
    - `components/shared/BaseButton.tsx`, `BaseInput.tsx`, `BaseModal.tsx` (full-screen below `md:`, centered panel at `md:`+, per Requirement 17.3), `BaseToast.tsx`, `ConfirmDialog.tsx`, `LoadingState.tsx`, `ErrorState.tsx`; `app/layout.tsx` wraps children in `AuthProvider` and `ToastProvider` and renders `BaseToast`
    - _Requirements: 17.3, 18.1, 18.2, 18.3_
    - _Design: Project structure; Responsive Layout; Error Handling & Toast Mapping_

  - [x] 2.2 Implement the registration and login pages
    - `components/auth/RegisterForm.tsx` + `app/(auth)/register/page.tsx` (Requirement 1); `components/auth/LoginForm.tsx` + `app/(auth)/login/page.tsx` (Requirement 2); client-side validation bounds matching the backend's Marshmallow constraints (name 1-100, email format, password 8-128 chars at registration)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 2.7_
    - _Design: Components and Interfaces → Auth_

  - [x] 2.3 Implement route protection
    - `app/boards/layout.tsx` (`AuthGuard`): waits for `isHydrating` to resolve, redirects to `/login` if unauthenticated; the login/register pages redirect to `/boards` if a Session already exists
    - _Requirements: 3.1, 3.2, 3.3_
    - _Design: Architecture → Rendering model; Routing map_

  - [x] 2.4 Implement the Board Dashboard
    - `components/board-dashboard/BoardList.tsx` (loading/empty/error states), `CreateBoardForm.tsx`, `app/boards/page.tsx`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_
    - _Design: Components and Interfaces → Board Dashboard_
    - Resolved 2026-11-27 (follow-up, moved to `/`): per direct user request (after discussing three options — redirect `/` to `/boards`, move the Dashboard to `/`, or a true Server Component at `/` requiring a cookie-based auth rearchitecture — the user picked moving the Dashboard), the Dashboard's content moved from `app/boards/page.tsx` to `app/page.tsx`, wrapped in the shared `AppShell` like `/profile`/`/my-tasks`; `app/boards/page.tsx` is now a Server Component calling `redirect("/")` for legacy links. Every hardcoded post-auth navigation target (`useLoginForm`, `useRegisterForm`, `useGuestRedirect`, `useBoardSettings`'s post-delete navigation, `AppShell`'s logo link) updated from `/boards` to `/`. One bug caught by `npx next build` (not by `tsc`/`eslint`): `useBoardDashboard` reads `BoardSummaryContext`, which only exists inside `AppShell`'s own subtree — calling it directly in the page component (outside/above `AppShell` in the tree) threw `"useBoardSummary must be used within a BoardSummaryProvider"` at static-generation time; fixed by moving the hook call into a small `DashboardContent` child component rendered as `AppShell`'s `children`. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean; build's route list confirms `/` renders the Dashboard and `/boards` redirects.

  - [x] 2.5 Implement the Board page shell, settings, and membership panel
    - `components/board/BoardView.tsx` (consumes `useBoard`, renders Columns without drag yet), `BoardHeader.tsx` (rename/delete, owner-only), `MemberPanel.tsx` + `InviteMemberForm.tsx` (owner-only invite/role-change/remove, read-only list for other Roles), `app/boards/[boardId]/page.tsx`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_
    - _Design: Components and Interfaces → Board Page Shell, Settings, and Membership_

  - [x] 2.6 Implement Column and Card rendering and CRUD (no drag yet)
    - `components/board-column/BoardColumn.tsx` + `AddColumnForm.tsx` (create/rename/delete, `viewer`-hidden); `components/card-item/CardItem.tsx` + add-Card control (create Card, open Card Detail View on select)
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 9.1, 9.4_
    - _Design: Components and Interfaces → Column Management, Reordering, Card Management, Move, and Drag-and-Drop Scope_
    - Resolved 2026-11-23: Requirement 7.7 (Hover Zoom Effect, added after this task was first written — see CHANGELOG) implemented on `BoardColumn.tsx`'s root: a resting `scale-100`, `hover:scale-[1.02]`, and `transition-transform duration-200 ease-out`, split across the dnd-kit-positioned outer element and an inner element carrying the hover classes, since `useSortable`'s inline `transform` style (present even at rest) would otherwise be overridden by — or fight — the same CSS property as the Tailwind hover class on one shared element; hover classes are omitted while `isDragging` so the effect never conflicts with the active drag transform. Verified manually in a real browser (DevTools touch/device emulation correctly reports `(hover: none)` and suppresses it, per spec).

  - [x] 2.7 Wire up drag-and-drop in `BoardView`
    - `DndContext` with `PointerSensor`, `TouchSensor`, `KeyboardSensor` (`sortableKeyboardCoordinates`); nested `SortableContext`s (Columns, and each Column's Cards); `DragOverlay` preview; `onDragStart`/`onDragOver`/`onDragEnd`/`onDragCancel` calling `useBoardDnd.reorderColumn`/`moveCard`; a `keydown` listener cancelling the active drag on `Escape`; `autoScroll` left enabled; `aria-label`s on drag handles
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 10.1, 10.2, 10.3, 10.4, 10.5, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 11.9_
    - _Design: Drag-and-Drop Design (Requirement 11)_
    - Found and fixed 2026-11-18 (see CHANGELOG V4): `resolveCardDropTarget` computed a dragged Card's drop index from `dragPreviewColumns`, which `onDragOver` had already mutated to include the dragged Card inside its drop-target Column — double-counting it and sending a `target_position` one past the backend's valid range. Reported live by the user as a `VALIDATION_ERROR` ("Must be between 0 and 0, inclusive.") when moving a Card into an empty Column. Fixed by excluding the active Card from the Column's Cards before computing the index, in both the "card" and "column"/"column-dropzone" branches. Also resolved: the CORS gap flagged in Task 2.16's note below is fixed per `task-management-backend` CHANGELOG V5, so the frontend can now reach the backend cross-origin in dev without a proxy.

  - [ ]* 2.8 Write interaction tests for the drag-and-drop paths
    - Simulated pointer-drag, touch-drag, and keyboard (Tab → Space → Arrow → Space) reorder/move sequences; a cancelled drag (Escape, or drop outside a valid target) leaves the Board state and network calls unchanged
    - _Requirements: 11.2, 11.5, 11.6_

  - [x] 2.9 Implement the Card Detail View and Staleness Indicator
    - `components/card-detail/CardDetailView.tsx` (via `BaseModal`; editable for `owner`/`member`, read-only for `viewer`); `components/card-item/StalenessBadge.tsx` used in both `CardItem` and `CardDetailView`
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 9.6, 15.1, 15.2, 15.3, 15.4, 17.3_
    - _Design: Components and Interfaces; Correctness Properties → Property 3_

  - [x] 2.10 Implement Label management and assignment
    - `components/card-detail/CardLabelPicker.tsx` (toggle Labels on a Card) plus a Board-level Label create/delete control (e.g. within `BoardHeader` or a dedicated panel)
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_
    - _Design: Components and Interfaces_
    - Superseded 2026-11-23 by Task 2.31 — see that task's resolution note. The board-level control this task originally built (`LabelPanel.tsx`/`useBoardLabels.ts`) was removed, not kept alongside the new Card-level popover, per the user's explicit request that Label management live only where a Card is edited.

  - [x] 2.11 Implement the Comment thread
    - `components/card-detail/CardCommentThread.tsx`: ascending-order list, add form (disabled submit when invalid per Requirement 13.5), delete control shown only to the Comment's author or the Board's `owner`
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6_
    - _Design: Components and Interfaces_

  - [x] 2.12 Implement the Attachment list
    - `components/card-detail/CardAttachmentList.tsx`: ordered list, file-select upload (not drag-and-drop, per Requirement 11.9) with client-side size/filename checks, upload-progress indicator, delete control
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_
    - _Design: Components and Interfaces_

  - [ ]* 2.13 Write component tests for Role-based conditional rendering
    - For each Role (`owner`/`member`/`viewer`), assert `BoardHeader`, `MemberPanel`, `BoardColumn`, `CardItem`, `CardDetailView`, and `CardLabelPicker` render exactly the controls Requirements 5-14 permit for that Role, and none of the controls they forbid
    - _Requirements: 5.2, 6.7, 7.4, 8.4, 9.5, 10.5, 12.5, 16.1_

  - [x] 2.14 Cross-cutting audit: responsive layout, Role changes, and loading/error/Toast coverage
    - Verify `BoardView`'s column layout and `BaseModal`'s full-screen/centered behavior at both sides of the `md:` breakpoint; verify a Board re-fetch after a Role change updates rendered controls per Requirement 16.2; verify every primary-content fetch (Dashboard list, Board detail, Card Detail View) renders `LoadingState`/`ErrorState` and every mutation surfaces the correct Toast per the Error Handling & Toast Mapping table
    - _Requirements: 16.2, 16.3, 17.1, 17.2, 17.3, 18.1, 18.2, 18.3, 18.4_
    - _Design: Responsive Layout; Error Handling & Toast Mapping_
    - Found and fixed 2026-11-14: every mutation site called `show("error", getErrorMessage(err))` unconditionally, including for `AUTHENTICATION_REQUIRED` — contradicting the mapping table's explicit "no Toast" rule for that code (the User is already being redirected to `/login`). Added `utils/errorMessages.ts`'s `showErrorToast()` (skips the Toast for `AUTHENTICATION_REQUIRED`, otherwise shows the mapped message) and switched all ~12 call sites (`useBoardDnd`, `useCardDetail`, `BoardHeader`, `MemberPanel`, `CreateBoardForm`, `RegisterForm`, `LoginForm`) to call it instead of `show`+`getErrorMessage` directly. Responsive breakpoints, loading/error coverage, and Requirement 16.2's role-refetch path were verified already correct.

  - [ ]* 2.15 Write end-to-end tests for the primary user flows
    - Register → log in → create Board → add Column/Card → drag-reorder → log out; reload mid-session restores the Session without re-login; an API response forcing a 401 mid-session logs the user out and redirects to `/login`
    - _Requirements: 1, 2, 3, 4, 7, 8_

  - [x] 2.16 Final checkpoint - ensure the full frontend test suite passes
    - Ensure all tests pass; manually walk through each of Requirements 1-18's acceptance criteria against the running app against a running `task-management-backend` instance, ask the user if questions arise.
    - Resolved 2026-11-14: no test runner is configured (optional Tasks 1.9/1.14/1.16/1.17/2.8/2.13/2.15 deferred by the user's own choice at the Phase 1 checkpoint); `tsc --noEmit`, `eslint`, and `next build` all pass clean across every file touched in Phase 2. Ran the actual `task-management-backend` locally (`flask db upgrade` + `flask run`) against Postgres and drove its real API end-to-end — register, login, create/rename/delete Board, create/move Cards and Columns (incl. `version` increments), create/assign Labels, add Comments, upload an Attachment, invite/role-change/remove a Member, and the 401/403/404/409 error paths — to confirm the frontend's request/response assumptions against the live contract, since no browser-automation tool was available in this session for a literal click-through (flagged to the user). Found and fixed 3 real integration bugs this surfaced: (1) every 409 conflict (duplicate email, already-a-member, sole-owner) comes back as the single code `CONFLICT`, not the distinct `EMAIL_ALREADY_REGISTERED`/`MEMBERSHIP_ALREADY_EXISTS`/`SOLE_OWNER_CONFLICT` design.md names — `getErrorMessage`/`RegisterForm`/`InviteMemberForm` now branch on `CONFLICT` and pass the backend's own message through; (2) `invite_member`'s and `change_role`'s responses omit `name`/`email` (only the list endpoint's rows carry those) — `MemberPanel` now re-fetches after invite and merges only `role` (not the whole row) after a role change, instead of overwriting a member row with an incomplete object; (3) confirmed (not a bug) every other code (`VALIDATION_ERROR`, `AUTHENTICATION_FAILED`, `AUTHENTICATION_REQUIRED`, `FORBIDDEN`, `STALE_POSITION`, every `*_NOT_FOUND`) matches design.md exactly. Also surfaced to the user: the backend has no CORS configuration, so the browser frontend cannot call it cross-origin in dev as-is — out of this frontend spec's scope to fix, needs a decision (backend CORS vs. a Next.js dev proxy).

  - [x] 2.17 Implement the Account Menu and Password Change (Requirement 19)
    - `components/shared/UserMenu.tsx` (+ `UserMenuItem`): displays `user.name` in `app/boards/layout.tsx`'s top bar, opens a `role="menu"` panel on click, closes on outside click/Escape/item-select. `components/account/ChangePasswordForm.tsx` (rendered in the existing `BaseModal` from the menu's "Reset Password" item): current/new/confirm-new-password fields, client-side length + confirm-match validation, calls the new `useAuth.changePassword` (`PATCH /api/auth/password`); `AUTHENTICATION_FAILED` shown inline on the current-password field (backend's own message, not the login form's generic one), `VALIDATION_ERROR` inline per field, success Toast + modal close
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7_
    - _Design: Components and Interfaces → Account Menu and Password Change; Error Handling & Toast Mapping (`AUTHENTICATION_FAILED` row)_
    - Verified 2026-11-18: `tsc --noEmit` and `eslint` both pass clean; the new `PATCH /api/auth/password` backend endpoint (`task-management-backend` CHANGELOG V6) was smoke-tested end-to-end directly against a scratch backend instance — wrong current password, validation errors, and a successful change (old password rejected afterward, new password accepted) all matched this form's expected `error.code`/`error.fields` shapes.
    - Resolved 2026-11-30 (follow-up, endpoint moved): `task-management-backend` CHANGELOG V24 split its `users` blueprint, moving `change_password` from `PATCH /api/auth/password` to `PATCH /api/users/password` (register/login moved to a new `auth` blueprint instead, keeping their own paths unchanged). `useAuth.changePassword` (`hooks/useAuth.ts`) updated to call the new path; no UI/behavior change for `ChangePasswordForm` itself.

  - [x] 2.18 Extract local component state/logic into dedicated feature hooks, per revised `frontend.md` Component Structure #6
    - An audit found 13 components holding `useState`/`useEffect`/validation/handlers directly rather than in a custom hook; re-grepping against the tightened rule surfaced 4 more (`AddColumnForm`, `CardItem`, `GuestGuard`, `BoardsLayout`). Added one feature hook per component/page (17 total — `useAuthGuard`, `useGuestRedirect`, `useLoginForm`, `useRegisterForm`, `useChangePasswordForm`, `useCreateBoardForm`, `useBoardSettings`, `useBoardMembers`, `useInviteMemberForm`, `useBoardViewController`, `useBoardLabels`, `useAddColumnForm`, `useBoardColumn`, `useCardItem`, `useCardDetailForm`, `useCardCommentThread`, `useCardAttachmentList`) and reduced each component/page to calling its hook, reading a permission predicate off `useBoard()`, and rendering. `BaseModal`/`UserMenu`/`ConfirmDialog` left as-is under the new shared-primitive exception.
    - _Requirements: N/A (internal architecture rule, no observable behavior change)_
    - _Design: Architecture → Custom hook convention; Project structure → hooks/_
    - Verified 2026-11-21: `npx tsc --noEmit` and `npx eslint .` both pass clean; re-grepped `components/` and `app/` for `useState|useEffect|useCallback|useMemo|useReducer` and confirmed the only remaining hits are `BaseModal`/`UserMenu` (the shared-primitive exception).

  - [x] 2.19 Implement Card Assignment (Requirement 20)
    - `components/card-detail/AssigneePicker.tsx` (rendered inside `CardDetailView`): a `<select>`-style control listing `BoardContext`'s current member list plus an "Unassigned" option, pre-selected to the Card's `assignee_id`; `hooks/useCardAssigneePicker.ts` applies the optimistic update to `BoardContext`'s `assignee_id` immediately, calls `PATCH .../cards/<card_id>` with `{ assignee_id }`, and on failure restores the previous value and shows a Toast; gated by the existing `canEditContent(myRole)` predicate (read-only render for `viewer`); `components/card-item/CardItem.tsx` renders the assigned member's initials from the same Card data, no additional fetch
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5_
    - _Design: Components and Interfaces → Card Assignment (Requirement 20)_
    - Resolved 2026-11-26: implemented as designed, plus one prerequisite not listed above — `BoardContext` (Task 1.11) now also exposes `members: Membership[]`, from the same `GET /api/boards/<id>/members` request it already issues to derive `myRole` (no extra fetch), so `AssigneePicker`/`CardItem` can resolve member names/initials. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean. Verified end-to-end against the running dev servers (`task-management-backend` on `:5050`, this app on `:3000`) via direct authenticated API calls: `PATCH .../cards/<id>` with `{assignee_id}` returns the Card with `assignee_id` set, and reading it back afterward confirms the value persisted; the assignment was reverted to `null` afterward so the live demo board's data was left as found. **Not verified by driving an actual browser** — no browser-automation tool was available in this session (same limitation noted at Tasks 2.16/2.30's checkpoints).

  - [x] 2.20 Implement the Notification Bell and Panel (Requirement 21)
    - `context/NotificationContext.tsx` + `NotificationProvider` (mounted in `app/boards/layout.tsx` alongside `AuthGuard`), backed by `hooks/useNotificationPolling.ts` (a single `useEffect`-owned `setInterval` polling `GET /api/notifications/unread-count` every 30s while a token is present, with `clearInterval` in its cleanup on every token change and on unmount, and a `cancelled` flag guarding an in-flight poll from a just-ended Session); `components/shared/NotificationBell.tsx` (reads `unreadCount`/`openPanel` from `NotificationContext` only, shows a badge only when `unreadCount > 0`); `components/shared/NotificationPanel.tsx` + `hooks/useNotificationPanel.ts` (fetches `GET /api/notifications` on open, sends `PATCH .../<id>/read` or `PATCH /api/notifications/read-all`, updates the clicked Notification's local read state and calls `NotificationContext`'s `decrementUnread`/`setUnreadCount(0)` without waiting for the next poll, navigates to a Notification's Board/Card unless it is no longer accessible, in which case it shows a Toast instead); background poll failures leave the last count displayed with no Toast and retry on the next interval
    - _Requirements: 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 21.7, 21.8, 21.9_
    - _Design: Components and Interfaces → Notifications (Requirement 21); State Management → `NotificationContext`_
    - Resolved 2026-11-26: implemented as designed, with one deviation — `openPanel`/`isOpen` plus its outside-click/Escape-to-close effect live directly in `NotificationContext`'s Provider (not a separate hook), since `NotificationBell` (the button) and `NotificationPanel` (the dropdown, rendered as `NotificationBell`'s child, same nesting `SearchBar`/`SearchResultsPanel` use) both need to read/drive the same `isOpen` flag; `useNotificationPolling` stays scoped to the recurring timer alone, as its name says. Added `types/notification.ts` (mirrors `NotificationResponseSchema`) and `NOTIFICATION_NOT_FOUND`/`INVALID_ASSIGNEE` rows to `utils/errorMessages.ts`. R21.5/21.7's "no longer accessible" check calls `GET /api/boards/<board_id>` before navigating (a Notification can outlive the User's membership on the Board/Card it refers to, per backend R17.11) and shows a Toast instead of navigating on `FORBIDDEN`/`BOARD_NOT_FOUND`. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean. Verified end-to-end against the running dev servers via direct authenticated API calls: assigning a Card to a second test User produced a `card_assigned` Notification for them with exactly the shape `types/notification.ts` expects, `unread_count` incremented, `PATCH .../<id>/read` and `PATCH /api/notifications/read-all` both matched the mapped request/response shapes (`204` on mark-all, handled by `apiRequest`'s existing `res.status === 204` branch). **Not verified by driving an actual browser** — no browser-automation tool was available in this session.

  - [ ]* 2.21 Write timer-lifecycle test for Property 5: polling timer lifecycle
    - Using Jest fake timers, assert that for any sequence of `token` transitions passed to `useNotificationPolling` (none → a token, a token → a different token, a token → `null`), at most one `setInterval` timer is pending at any instant, and every transition's cleanup calls `clearInterval` before a new timer (if any) starts
    - **Validates: Requirements 21.1, 21.2**

  - [ ]* 2.22 Write timer-lifecycle test for Property 6: unread count reflects only successful polls
    - Using Jest fake timers with a mocked `apiRequest` that alternates success/failure, assert the displayed `unreadCount` after a sequence of polls equals the value returned by the most recent successful poll, unchanged by any failed poll in between
    - **Validates: Requirements 21.8**

  - [ ]* 2.23 Write component tests for Assignee/Notification Role-based rendering and error mapping
    - For each Role, assert `AssigneePicker` renders (editable for `owner`/`member`, read-only with no control for `viewer`) per Requirement 20.1/20.5; assert `NotificationPanel` renders the Error Handling & Toast Mapping table's `INVALID_ASSIGNEE` and `NOTIFICATION_NOT_FOUND` rows correctly (revert + Toast; remove-from-list + Toast, respectively)
    - _Requirements: 20.1, 20.5, 21.7, 21.9_
    - Not implemented this round — no test runner is configured in this project yet (same deferral as every other optional task since Task 1.18's checkpoint).

  - [x] 2.24 Checkpoint - ensure Card Assignment and Notifications integrate with existing role checks and error/toast mapping
    - Verify `AssigneePicker`'s optimistic update/revert matches the same pattern as every other `BoardContext` mutation (Task 1.13); verify the polling timer starts on login and is torn down on logout/token-expiry/unmount with no further poll request observed afterward; verify the `INVALID_ASSIGNEE` and `NOTIFICATION_NOT_FOUND` rows of the Error Handling & Toast Mapping table against the running app; ask the user if questions arise
    - _Requirements: 20, 21_
    - _Design: Error Handling & Toast Mapping_
    - Resolved 2026-11-26: `AssigneePicker`'s `setAssignee` calls the exact same `useBoardDnd.updateCard` (Task 1.13) every other Card field edit uses, so its optimistic-apply/revert-on-failure path is identical by construction, not separately reimplemented. Confirmed the polling timer's `token`-keyed effect (`useNotificationPolling`) clears its `setInterval` on every `token` change including `null` (logout/expiry), via code review of the cleanup function — not separately observed over a live 30s window in this session. The `INVALID_ASSIGNEE`/`NOTIFICATION_NOT_FOUND` error-mapping rows were verified by reading `utils/errorMessages.ts`'s new branches directly rather than triggering each over the running app (triggering `INVALID_ASSIGNEE` needs a non-member user id, `NOTIFICATION_NOT_FOUND` a deleted Notification id — neither reachable through the UI itself). `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.

  - [x] 2.25 Implement the Board Navigation Sidebar (Requirement 22)
    - `context/BoardSummaryContext.tsx` + `BoardSummaryProvider` (mounted in `app/boards/layout.tsx` alongside `AuthGuard`/`NotificationProvider`): fetches `GET /api/boards` once per Session, exposing `{ boards, isLoading, error, refresh, upsertBoard, removeBoard }`; refactor `useBoardDashboard` (Task 1.12) to read from this context instead of fetching independently, and have `useCreateBoardForm` (Task 2.4) and `useBoardSettings` (Task 2.5, rename/delete) call `upsertBoard`/`removeBoard` alongside their existing updates
    - `components/shared/BoardSidebar.tsx` + `hooks/useBoardSidebar.ts`: renders the Board list from `BoardSummaryContext`, highlights the entry matching `useParams<{ boardId?: string }>()`, reuses `LoadingState`/`ErrorState`/the Dashboard's empty-state copy, and opens `CreateBoardForm` (Task 2.4) in a `BaseModal` from its own "+ Create board" control; `isOpen` state defaults from `window.matchMedia("(min-width: 768px)")` and is toggled by a hamburger button `app/boards/layout.tsx` renders only below `md:`
    - _Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 22.6, 22.7, 22.8, 22.9_
    - _Design: Components and Interfaces → Board Navigation Sidebar (Requirement 22); Correctness Properties → Property 7_
    - Resolved 2026-11-23: implemented as designed, with two adjustments. (1) `NotificationProvider` doesn't exist in code yet (Requirement 21/Task 2.20 remain unimplemented), so `BoardSummaryProvider` is mounted alongside `AuthGuard` only. (2) `createBoard` itself (the `POST /api/boards` call, not just `upsertBoard`) was centralized into `BoardSummaryContext` rather than duplicated in `useBoardDashboard` and `useBoardSidebar` separately, so the Dashboard's and Sidebar's own create-Board forms call the exact same function; `useBoardDashboard`'s public interface is otherwise unchanged. The mobile toggle is a floating button rendered by `BoardSidebar` itself (shown only while collapsed) rather than a button in `app/boards/layout.tsx`'s header, keeping all Sidebar-specific state in one component/hook pair instead of splitting it across the layout. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.
    - Resolved 2026-11-23 (follow-up, Requirement 22.9 added after the above): per user request, the Sidebar is now also manually minimizable at desktop size, not only collapsed-by-default below `md:`. Added a "«" minimize button to the Sidebar's own header (calls `close()`) and removed the `md:hidden` restriction from the floating reopen button, so it is visible — and functional — at every viewport size while the Sidebar is minimized. No new component/hook; both controls reuse `useBoardSidebar`'s existing `isOpen`/`toggle`/`close`. `npx tsc --noEmit` and `npx eslint .` pass clean.
    - Resolved 2026-11-23 (second follow-up): per the user's own reference CSS snippet (a `.sidebar`/`.collapsed` width-transition pattern), replaced the slide-over/backdrop + floating-reopen-button implementation above with a single always-rendered `<aside>` whose own `width` animates between `16rem` and `52px` via `transition-[width] duration-200 ease-out` — never an overlay, at any viewport size. The minimize/restore control now lives permanently inside the Sidebar's own header ("«"/"»"), since the rail itself is always on screen; the floating button and backdrop/slide-over markup were removed, along with `useBoardSidebar`'s now-unused `close` return value (`toggle`'s existing boolean flip covers both directions). While minimized, the header title, "+ Create board" label, and each Board's name label are hidden with `hidden` (matching the snippet's `.collapsed .nav-label { display: none }`); each Board entry gained a small per-Board icon (first letter of its name) so entries stay reachable at the 52px width, with `whitespace-nowrap` on each label to stop mid-transition wrapping. Requirements 22.8/22.9 and the design's "Responsive collapse and manual minimize" note were updated to describe the rail, not the overlay. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.
    - Resolved 2026-11-23 (third follow-up, visual restyle only — no requirement/behavior change): per a reference screenshot the user supplied (icon+label nav rows, a boxed chevron toggle button), restyled `BoardSidebar`. Added local inline-SVG `ChevronIcon`/`BoardIcon`/`PlusIcon` (no icon package installed in this project) — the "«"/"»" text glyphs became a boxed `ChevronIcon` button, each Board's per-initial circle became a fixed `BoardIcon` + name row (every Board now shares one glyph, matching the reference's one-icon-per-row-type look), and the small "+" button became a full "Create board" icon+label row at the bottom of the list, all at larger text/row size matching the reference. No prop or hook signature changed. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.
    - Resolved 2026-11-27 (fourth follow-up, Requirement 22.1 scope widened): per direct user feedback on a screenshot of `/my-tasks` showing no header/Sidebar, extracted the header+Sidebar+guard+providers out of `app/boards/layout.tsx` into a new `components/shared/AppShell.tsx`, since Next.js's file-based layout nesting can't reach `/profile`/`/my-tasks` (outside `app/boards/`) any other way. `app/boards/layout.tsx` is now a thin wrapper around `AppShell`; `app/profile/page.tsx`/`app/my-tasks/page.tsx` (Tasks 2.43/2.46) call it directly. Requirements 22.1 and the Glossary's "Board Navigation Sidebar" definition updated to say "every protected page," not just `/boards/*`. See Tasks 2.43/2.46's own follow-up notes for the two call sites' side of this change. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.

  - [ ]* 2.26 Write test for Property 7: shared Board list consistency
    - Using React Testing Library, mount a `BoardSummaryProvider` with a `BoardList`-consuming and a `BoardSidebar`-consuming child; assert that calling `upsertBoard`/`removeBoard` (simulating a create/rename/delete success) is reflected in both children's rendered output without a second fetch
    - **Validates: Requirements 22.7**
    - Not implemented this round — no test runner is configured in this project yet (same deferral as every other optional task since Task 1.18's checkpoint).

  - [x] 2.27 Implement Global Search (Requirement 23)
    - `context/SearchContext.tsx` + `SearchProvider` (mounted in `app/boards/layout.tsx` alongside `BoardSummaryProvider`), backed by `hooks/useGlobalSearch.ts`: holds `query`/debounced-fetch state (one `setTimeout` per `query` change, cleared by the effect's own cleanup, 300ms — Requirement 23.9), calls `GET /api/search?q=<query>` only for a non-empty, trimmed query, and exposes `{ query, setQuery, results, isLoading, error, isOpen, close }`
    - `components/shared/SearchBar.tsx`: the top-bar input, reading/writing `SearchContext`'s `query`, rendered on every `/boards/*` page (23.1)
    - `components/shared/SearchResultsPanel.tsx`: renders `results` as four labeled sections (Boards/Columns/Cards/Comments), each entry showing its location text built from the fields the backend's `SearchResultSchema` nests (23.3); loading/error/no-results states (23.6-23.8); closes on outside-click/Escape without clearing `query`, via the same pattern `UserMenu`/`BaseModal` already use (23.10); selecting a Board/Column result navigates to `/boards/<board_id>`, a Card/Comment result navigates to `/boards/<board_id>?card=<card_id>` (23.4)
    - Extend `useBoardViewController` (Task 2.5) to read an optional `card` search param via `useSearchParams()` once the Board's data has loaded and, if it matches a Card on the Board, open that Card's Detail View the same way selecting it directly would — read once on mount, not re-applied on every re-render
    - `types/search.ts`: `BoardSearchResult`, `ColumnSearchResult`, `CardSearchResult`, `CommentSearchResult`, `SearchResults`
    - _Requirements: 23.1, 23.2, 23.3, 23.4, 23.5, 23.6, 23.7, 23.8, 23.9, 23.10_
    - _Design: Components and Interfaces → Global Search (Requirement 23); Correctness Properties → Property 8_
    - Resolved 2026-11-23: implemented as designed, with the outside-click/Escape listener (23.10) and the `containerRef` it attaches to living inside `useGlobalSearch` itself rather than in `SearchBar`/`SearchResultsPanel` directly, per the tightened Component Structure #6 rule (Task 2.18) — `SearchBar` renders the ref'd wrapper and `SearchResultsPanel` as its child so a click inside the dropdown still counts as "inside" the Search Bar. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean (including the `useSearchParams()` usage in `useBoardViewController`, which built with no Suspense-boundary warning).

  - [ ]* 2.28 Write timer-lifecycle test for Property 8: search debounce fires at most once per interval
    - Using Jest fake timers, assert that a burst of `setQuery` calls within one `debounceMs` window yields exactly one `apiRequest` call, carrying the last value `query` held when the window elapsed
    - **Validates: Requirements 23.9**
    - Not implemented this round — no test runner is configured in this project yet.

  - [ ]* 2.29 Write component test for Search Result location rendering and navigation
    - For one result of each type (Board, Column, Card, Comment), assert the rendered location text matches Requirement 23.3's per-type composition, and that selecting a Card/Comment result calls `router.push` with a `?card=<id>` query string while a Board/Column result does not
    - _Requirements: 23.3, 23.4_
    - Not implemented this round — no test runner is configured in this project yet.

  - [x] 2.30 Checkpoint - ensure the Sidebar and Search integrate with existing Board state and responsive breakpoints
    - Verify `BoardSummaryContext` and `BoardContext`/the Dashboard's own list never drift after a create/rename/delete performed through either surface; verify the Sidebar's collapse/toggle at both sides of the `md:` breakpoint; verify a Card/Comment Search Result opens the correct Card Detail View on a Board the User still has access to, and that a stale/inaccessible result's navigation fails gracefully (same `*_NOT_FOUND` → Toast handling as Notifications); ask the user if questions arise
    - _Requirements: 22, 23_
    - Resolved 2026-11-23: `tsc --noEmit`, `eslint`, and `next build` all pass clean against a live `task-management-backend` instance (the new `/api/search` endpoint, Backend CHANGELOG V11). Verified via code review that `upsertBoard`/`removeBoard` are called from every Board create/rename/delete path (`BoardSummaryContext.createBoard`, `useBoardSettings`) so `BoardContext`, the Dashboard, and the Sidebar read from the same source of truth with no separate fetch to drift. **Not verified by driving an actual browser** — no browser-automation tool was available in this session (flagged to the user, same limitation noted at Task 2.16's checkpoint for the original Phase 2 rollout). A Card/Comment Search Result's `*_NOT_FOUND` → Toast handling for a stale/inaccessible reference was not specifically exercised either, since it requires a live UI session to trigger.
    - _Design: Responsive Layout; Error Handling & Toast Mapping_

  - [x] 2.31 Redesign Label management as a Card-level popover (Requirement 12, extended)
    - `BoardContext` (Task 1.11): fetch `GET /api/boards/<id>/labels` in the same `Promise.all` as the Board detail/member requests, so `labels` is a complete Board-wide list from page load rather than only Labels created this session (12.7)
    - `utils/boardTransforms.ts`: new `optimisticallyUpdateLabel`; `hooks/useBoardDnd.ts`: new `updateLabel(labelId, name, color)` calling `PATCH /api/boards/<id>/labels/<label_id>`, following the same optimistic-apply/revert-on-`catch` shape as every other mutation, reconciled via the existing `applyConfirmedLabel` (12.8)
    - New `hooks/useCardLabelPicker.ts` + rewritten `components/card-detail/CardLabelPicker.tsx`: a popover (outside-click/Escape-to-close, mirroring `useGlobalSearch`) with a search-filtered list view (checkbox + colored bar per Label to toggle assignment, a pencil button per Label opening the editor view) and an editor view (color-filled name preview, name field, color-swatch grid, Save/Create, and Delete via the existing `ConfirmDialog`) for both creating a new Label and editing an existing one (12.1, 12.2, 12.3, 12.4, 12.6, 12.8, 12.9)
    - Removed `components/board/LabelPanel.tsx` and `hooks/useBoardLabels.ts` (Task 2.10's original board-level surface) along with the "Labels" toggle button/panel in `components/board/BoardView.tsx` and the corresponding `isLabelPanelOpen`/`toggleLabelPanel` state in `hooks/useBoardViewController.ts` — there is no board-level Label management surface anymore (12.9)
    - `components/card-detail/CardDetailView.tsx`: renders the Card's assigned Labels as colored chips for every Role (now resolvable for any Label, not just session-created ones), and mounts `CardLabelPicker` only for `owner`/`member` (12.5)
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10_
    - _Design: Components and Interfaces → Label Management (Requirement 12)_
    - Resolved 2026-11-23: per user request (Trello-style label popover opened from the Card Detail View, not a separate board page, with full create/rename/recolor/delete), paired with the backend's new list/update Label endpoints (`task-management-backend` CHANGELOG V12). `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean. **Not verified by driving an actual browser** — no browser-automation tool was available in this session; checked instead via the running dev server's HMR/compile log (no runtime errors in the final state) and by confirming the backend endpoints it depends on pass their own integration tests.
    - Found and fixed 2026-11-23 (reported live by the user: toggling a Label in the popover showed no checkmark/chip): `CardDetailView.tsx` was reading the assigned-Label set off `card.label_ids` — `useCardDetail`'s own separate single-Card fetch — while `assignLabel`/`removeLabel` (`useBoardDnd`) only ever mutate `BoardContext`'s `columns`, which that separate fetch has no way to observe. Fixed by deriving `assignedLabelIds` from `findCard(columns, card.id)?.label_ids` (falling back to `card.label_ids` only if the Card isn't found in `BoardContext`, e.g. a transient state), passed to both the read-only chips and `CardLabelPicker`. This bug predates this task — the original `CardLabelPicker` (Task 2.10) read from the same wrong source — but was never caught because Label assignment had no prior manual test pass. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` re-verified clean.
    - Extended 2026-11-23 (Requirement 12.10 added after the above, per user request with an attached mockup of a plain Card with no Label indicator): `components/card-item/CardItem.tsx` now resolves `card.label_ids` against `BoardContext.labels` and renders each as a small colored bar above the title — color only, Trello's compact board-view style, distinct from `CardDetailView`'s full name+color chip. No new hook: both pieces of state it reads were already live, so a toggle made via `CardLabelPicker` shows up here immediately. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.

  - [x] 2.32 Render a Card's due date on its Board-view entry (Requirement 9.8)
    - `types/board.ts`: added `due_date: string | null` to `CardSummary`
    - `hooks/useBoardDnd.ts`: `createCard`'s optimistic placeholder now sets `due_date: dueDate ?? null`
    - `utils/boardTransforms.ts`: `confirmedCardFields` now carries `due_date` through on Card create/update confirmation, alongside its existing `label_ids`/`is_stale`/`days_in_column`/`comment_count` fields
    - `components/card-item/CardItem.tsx`: renders `Due {card.due_date}` next to the Staleness badge when set, matching `CardDetailView`'s existing plain-text due-date label; renders nothing when `due_date` is null
    - _Requirements: 9.8_
    - _Design: "Due Date on the Board-view Card entry (Requirement 9.8)" under Column Management, Reordering, Card Management, Move, and Drag-and-Drop Scope_
    - Resolved 2026-11-24: per user request, paired with `task-management-backend` CHANGELOG V14 (added `due_date` to `CardSummarySchema`, the field `GET /api/boards/<id>` was missing it from). `npx tsc --noEmit` passes clean. Verified end-to-end against the running dev servers: a Card with a `due_date` set in the dev DB did not show it in the Board view until the Flask dev server (no reloader active under this `FLASK_ENV=development` config) was restarted to pick up the backend schema change — confirmed via a direct authenticated `GET /api/boards/<id>` call that the response now includes `"due_date"` before re-checking the UI.
    - Restyled 2026-11-24 (per user request): moved the due-date label from inline in the Staleness-badge/comment-count row to its own line directly below the title, in `text-[10px]` — smaller than that row's `text-xs` — rather than matching it. `npx tsc --noEmit` and `npx eslint .` pass clean.

  - [x] 2.33 Wire `assignee_id` into `CardSummary` (prerequisite for Board Filtering and for Requirement 20.4's existing `CardItem` rendering)
    - `types/board.ts`: add `assignee_id: string | null` to `CardSummary` (the `due_date` half of this same prerequisite already landed in Task 2.32)
    - `hooks/useBoardDnd.ts`: `createCard`'s optimistic placeholder sets `assignee_id: null` (a Card has no Assignee at creation); `UpdateCardPatch` gains `assignee_id?: string | null` and `updateCard`'s optimistic transform carries a changed `assignee_id` through, same as every other field it already handles
    - `utils/boardTransforms.ts`: `confirmedCardFields` carries `assignee_id` through on Card create/update confirmation, alongside its existing `due_date`/`label_ids`/`is_stale`/`days_in_column`/`comment_count` fields
    - _Requirements: 20.4 (prerequisite), 24 (prerequisite)_
    - _Design: Board Filtering (Requirement 24) → "Prerequisite" note; Card Assignment (Requirement 20)_
    - Resolved 2026-11-26: also added `assignee_id: string | null` to `types/card.ts`'s `Card` (mirrors `CardResponseSchema`'s existing `assignee_id`, dump_only, allow_none) — needed so `confirmedCardFields`'s `confirmed: Card` parameter can read it; not listed in the task body above since it predates this task but had never been wired. Verified `app/blueprints/boards/service.py`'s `get_board` needs no backend change: `card.assignee_id` is already a real model column (Task 23.2), so `CardSummarySchema` (which already declares `assignee_id`) serializes it with no extra query. `npx tsc --noEmit` and `npx eslint .` both pass clean.

  - [x] 2.34 Implement `useBoardFilters`
    - `types/filters.ts`: `DueDateFilterOption` (`"overdue" | "due_today" | "due_this_week" | "no_due_date"`), `BoardFilterSelection` (`memberIds`/`dueDateOptions`/`labelIds` as `Set`s, with reserved `memberIds` pseudo-ids `"unassigned"` and `"assigned_to_me"`)
    - `hooks/useBoardFilters.ts`: holds `selection` state; `toggleMember`/`toggleDueDateOption`/`toggleLabel`/`clearAll` setters; `matchesMember` (treats `"unassigned"` as `card.assignee_id === null` and `"assigned_to_me"` as `card.assignee_id === currentUserId`, every other id matched directly against `card.assignee_id`); `matchesDueDate` (compares `card.due_date` against "today", reusing `dateUtils.ts`'s existing local-timezone "today"); `isCardVisible(card)` combining all three categories with AND-across/OR-within (Requirement 24.5); `activeFilterCount`
    - _Requirements: 24.2, 24.3, 24.5, 24.8, 24.9_
    - _Design: Board Filtering (Requirement 24)_
    - Resolved 2026-11-26: implemented as designed, with one deviation — `useBoardFilters` takes only `currentUserId` (no `columns` parameter): the design's pseudocode listed `columns` in the signature but never actually read it in the body (`isCardVisible` takes a Card directly as its own argument), so carrying it would be an unused parameter. Also added `dateUtils.ts`'s `getLocalDateString` — the design's text claimed `dateUtils.ts` "already computes" a local-timezone "today" for Requirement 15, but that file only ever formatted a backend-supplied elapsed-days number, with no actual date/today logic; `getLocalDateString` is the one new pure helper this task needed. `npx tsc --noEmit` and `npx eslint .` pass clean.

  - [ ]* 2.35 Write property test for Property 9: filter predicate is exactly AND-across-categories, OR-within-category
    - **Property 9** — for any Board's Cards and any `BoardFilterSelection`, `isCardVisible(card)` returns `true` if and only if, for every one of the three categories that has at least one selected option, `card` matches at least one of that category's selected options, and a category with zero selected options never excludes any Card; `isCardVisible` never reads or depends on anything outside its `card`/`selection`/`currentUserId` arguments
    - **Validates: Requirements 24.2, 24.3, 24.4, 24.5**
    - Not implemented this round — no test runner is configured in this project yet (same deferral as every other optional task since Task 1.18's checkpoint).

  - [x] 2.36 Implement `BoardFilterBar` and wire filtering into the Board page
    - `components/board/BoardFilterBar.tsx`: a popover (same outside-click/Escape-to-close pattern as `CardLabelPicker`/`SearchResultsPanel`) with three checkbox groups — Member (offering "No member", "Assigned to me", then one option per `BoardContext` member), Due Date ("Overdue"/"Due today"/"Due this week"/"No due date"), Label (one option per `BoardContext.labels`, shown with name and colored swatch) — a numeric badge showing `activeFilterCount`, and a "Clear filters" button calling `clearAll()`; renders for every Role (`owner`/`member`/`viewer`) with no `myRole` check, since it shows no mutating control
    - `hooks/useBoardViewController.ts`: call `useBoardFilters(effectiveColumns, user?.id ?? null)`; for each Column handed to `BoardColumn`, pass `cards={column.cards.filter(isCardVisible)}` and a new `hasHiddenCards={column.cards.length > 0 && filtered.length === 0}` boolean
    - `components/board-column/BoardColumn.tsx`: render the existing empty-state copy only when `column.cards.length === 0`, and a distinct "No cards match the current filters" message when `hasHiddenCards` is true, both read directly off props
    - _Requirements: 24.1, 24.4, 24.6, 24.7, 24.10_
    - _Design: Board Filtering (Requirement 24) → "Where filtering is applied"_
    - Resolved 2026-11-26: implemented as designed, with two adjustments. (1) `useBoardViewController` calls `useBoardFilters(user?.id ?? null)` (`useAuth`), not `effectiveColumns` — see Task 2.34's note; it derives a new `renderColumns: Array<{ column, cards, hasHiddenCards }>` from `effectiveColumns.filter(isCardVisible)` per Column, kept separate from `effectiveColumns` itself (which stays unfiltered — drag computations like `resolveCardDropTarget`/`activeCard` need every Card), and `BoardView` maps over `renderColumns` instead of `effectiveColumns` when rendering `BoardColumn`. (2) There was no pre-existing "Column has no Cards" empty-state copy for `BoardColumn` to keep rendering only when `column.cards.length === 0` — the task description assumed one existed; none was added, since inventing one wasn't asked for. Only the new "No cards match the current filters." message (`hasHiddenCards`) was added. Added `hooks/useBoardFilterBar.ts` for the popover's own open/closed state, per the one-hook-per-component convention (Task 2.18). `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.

  - [ ]* 2.37 Write component test for Board Filtering role visibility and hidden-Card non-draggability
    - Assert `BoardFilterBar` renders identically for `owner`/`member`/`viewer` (no control gated by Role); assert a Card excluded by `isCardVisible` is absent from the array `BoardColumn`'s `SortableContext` renders, so it is never wired up as a drag source, while still counting toward `hasHiddenCards`
    - _Requirements: 24.1, 24.10_
    - Not implemented this round — no test runner is configured in this project yet.

  - [x] 2.38 Checkpoint - ensure Board Filtering integrates with existing Board state, drag-and-drop, and per-Board reset
    - Verify `BoardFilterBar`'s selections reset to empty on navigating from one Board to another (24.9, via its natural remount inside `BoardView`); verify "Clear filters" deselects every option across all three categories (24.8); verify a Column with Cards all hidden by the current filters still renders with the distinct "no cards match" message rather than the no-Cards-at-all empty state (24.7); verify a hidden Card cannot be dragged and that Requirement 8/10's reorder/move behavior is otherwise unchanged (24.10); ask the user if questions arise
    - _Requirements: 24_
    - _Design: Board Filtering (Requirement 24)_
    - Resolved 2026-11-26: `useBoardFilters`'s state is instantiated inside `useBoardViewController`, called by `BoardViewContent` which is a child of `BoardView` — `BoardProvider`/`BoardView` are keyed by the `[boardId]` route param by Next.js routing itself, so navigating to a different Board remounts this whole subtree and resets the selection to empty with no extra effect needed (24.9), the same reasoning the design document gives. Confirmed via code review that a hidden Card is excluded from the array `BoardColumn`'s `SortableContext` renders (`cards={column.cards.filter(isCardVisible)}`), so dnd-kit never wires it up as a drag source (24.10) — `resolveCardDropTarget`/`moveCard`'s own logic is untouched, since they still operate on `effectiveColumns`, not the filtered `renderColumns`. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean. **Not verified by driving an actual browser** — no browser-automation tool was available in this session; the Board detail API response was confirmed (via a direct authenticated `GET /api/boards/<id>` call) to already carry every field `isCardVisible` needs (`assignee_id`, `due_date`, `label_ids`) on every returned Card.

  - [ ] 2.39 Implement the Due Date Reminder control inside `CardDetailView`'s edit form
    - `hooks/useCardDetailForm.ts`: add `ReminderOption` (`"none" | "1_day" | "2_days" | "1_week" | "custom"`), `reminderOption`/`customReminderDays`/`reminderError` state, seeded from `card.reminder_lead_time_days` the same way `title`/`description`/`dueDate` already are (`null` → `"none"`, `1`/`2`/`7` → their matching preset, any other integer → `"custom"` + `setCustomReminderDays`); `resolveReminderDays()` returning `null` whenever `dueDate === ""` or `reminderOption === "none"`, the preset's day count for `"1_day"`/`"2_days"`/`"1_week"`, and either the parsed custom value or `NaN` (signalling a validation error) for `"custom"`
    - `handleSubmit`: validate `resolveReminderDays()` is not `NaN` (set `reminderError`, abort, like the existing `titleError`/`descriptionError` checks) before adding `reminder_lead_time_days: resolveReminderDays()` to the same `onSave`/`useBoardDnd.updateCard` call that already carries `title`/`description`/`due_date` — no second request, reusing that call's existing optimistic-update/revert path
    - Clearing the Due Date field's change handler also resets `reminderOption` to `"none"` immediately, in the same handler, before submission (Requirement 25.8)
    - `components/card-detail/CardDetailView.tsx`: render the Reminder `<select>` (None/1 day before/2 days before/1 week before/Custom…), pre-selected per Requirement 25.1, plus the bounded (1-90 whole number) numeric input only when `reminderOption === "custom"` — both `disabled` whenever `dueDate === ""` with an explanatory message (25.2); for the `viewer` Role, render the Card's current Reminder Lead Time as plain read-only text via the same preset-label lookup and never mount the control (25.9)
    - _Requirements: 25.1, 25.2, 25.3, 25.4, 25.5, 25.6, 25.7, 25.8, 25.9_
    - _Design: Components and Interfaces → Due Date Reminder (Requirement 25)_

  - [ ]* 2.40 Write property test for Property 10: Reminder Lead Time is never shown or sent without a due date
    - **Property 10** — for any sequence of edits applied to `useCardDetailForm`'s `dueDate`/`reminderOption`/`customReminderDays` state, in any order, `resolveReminderDays()` returns `null` whenever `dueDate === ""` at that point, and the Reminder control's rendered `disabled` state is `true` under exactly the same condition
    - **Validates: Requirements 25.2, 25.8**

  - [ ]* 2.41 Write component test for Reminder control Role visibility and validation
    - For each Role, assert the Reminder `<select>` + custom input render (editable for `owner`/`member`, read-only text with no control for `viewer`, per 25.9); assert an empty/non-numeric/out-of-range Custom input blocks submission and shows the inline message (25.5) without calling `updateCard`; assert a failed update reverts the control to its last confirmed selection and shows a Toast (25.7)
    - _Requirements: 25.5, 25.7, 25.9_

  - [ ] 2.42 Checkpoint - ensure the Due Date Reminder control integrates with the existing Card edit form and optimistic-update path
    - Verify the Reminder field rides along in the same `updateCard` request as `title`/`description`/`due_date` rather than a separate call; verify disabling/resetting the control on an empty Due Date (25.2, 25.8) against the running app; verify the backend's cascade-clear rule (`task-management-backend` R19.4) and this control's own reset agree after a real due-date clear; ask the user if questions arise
    - _Requirements: 25_
    - _Design: Components and Interfaces → Due Date Reminder (Requirement 25); Correctness Properties → Property 10_

  - [x] 2.43 Implement the User Profile Page (Requirement 26)
    - `context/AuthContext.tsx`: add `updateUser(nextUser: User): void` to `AuthContextValue` — sets `user` state and rewrites the persisted `localStorage` session with `nextUser` and the existing `token` (no new token involved)
    - `hooks/useAuth.ts`: add `updateProfile(data: { name: string; email: string }): Promise<User>` — `PATCH`es `/api/users/me` with the current `token`, then calls `updateUser(nextUser)` and returns it; lets any `ApiError` propagate to the caller
    - `hooks/useProfileForm.ts`: seeds local `name`/`email` state from `AuthContext`'s `user` on mount (26.1); client-side validates `name` (1-100 chars, non-blank) and `email` (1-254 chars, basic format check) matching `RegisterSchema`'s bounds (Property 4); on submit calls `useAuth.updateProfile`, and on success shows a confirmation Toast (26.2); maps `CONFLICT` to an inline error on the `email` field using the backend's own message (26.3), `VALIDATION_ERROR` to inline per-field errors via `getErrorFields` (26.4), anything else to `showErrorToast`
    - `components/account/ProfileForm.tsx`: renders the `name`/`email` fields (no password field, 26.5) bound to `useProfileForm`'s state/handlers
    - `app/profile/page.tsx`: calls `useAuthGuard()` to redirect to `/login` when there is no Session (26.7); renders a minimal header ("Back to Boards" link) plus `ProfileForm`
    - `components/shared/UserMenu.tsx`: add an "Edit Profile" `UserMenuItem` above "Reset Password", navigating to `/profile` (26.6)
    - _Requirements: 26.1, 26.2, 26.3, 26.4, 26.5, 26.6, 26.7_
    - _Design: Components and Interfaces → User Profile Page (Requirement 26); Routing map; State Management → `AuthContext`; Error Handling & Toast Mapping; Correctness Properties → Property 4_
    - Resolved 2026-11-27: implemented as designed, with one small deviation — `UserMenuItem`'s navigation (`onClick={() => router.push("/profile")}`) is wired directly in `app/boards/layout.tsx` (which already holds `handleLogout`'s own navigation) rather than added to `useAuthGuard`, since it's a single-line navigation with no state of its own, not a stateful concern that hook's other fields (the account-menu/logout toggles) share. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean; `/profile` confirmed in the build's route list.
    - Resolved 2026-11-27 (follow-up): per direct user feedback (a screenshot of `/my-tasks` with no header/Sidebar — see Task 2.25's fourth follow-up), `app/profile/page.tsx` now wraps its content in the new `components/shared/AppShell.tsx` instead of rendering its own minimal header + a bare `useAuthGuard()` call; its own "Back to Boards" link was removed (the Sidebar already provides that). `ProfileForm`/`useProfileForm` are unchanged. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.

  - [ ]* 2.44 Write component test for the Profile form's validation and error mapping
    - Assert the form is pre-populated from `AuthContext.user` on mount (26.1); assert a `CONFLICT` response shows inline on the `email` field rather than a Toast (26.3); assert a `VALIDATION_ERROR` response shows inline per field (26.4); assert no password field is ever rendered (26.5)
    - _Requirements: 26.1, 26.3, 26.4, 26.5_
    - Not implemented this round — no test runner is configured in this project yet, same deferral as every other optional task since Task 1.18's checkpoint.

  - [x] 2.45 Checkpoint - ensure the User Profile Page integrates with the existing Session, Account Menu, and error/toast mapping
    - Verify `AuthContext.updateUser` leaves `token` and its expiry untouched while `user` reflects the new name/email immediately after a successful submit; verify the Account Menu's new "Edit Profile" item navigates to `/profile` and the existing "Reset Password" item is unaffected; verify an unauthenticated visit to `/profile` redirects to `/login` (26.7); ask the user if questions arise
    - _Requirements: 26_
    - _Design: Components and Interfaces → User Profile Page (Requirement 26)_
    - Resolved 2026-11-27: confirmed by code review (`updateUser` only ever reads/rewrites the existing `token` closure value, never calling `setToken`) and by `npx next build`'s clean route listing. **Not verified by driving an actual browser against a live backend** — the only backend dev server reachable on this machine's port 5050 during this round was a pre-existing process predating this session's backend changes (Task 2.22-equivalent limitation), so a live `PATCH /api/users/me` round-trip was not exercised; `task-management-backend`'s own Task 32.3 route tests cover that side.

  - [x] 2.46 Implement the My Tasks Page (Requirement 27)
    - `hooks/useMyTasks.ts`: fetches `GET /api/cards/mine` once on mount (`task-management-backend` Requirement 22), exposes `{ groups, isLoading, error, refetch }` where `groups` groups the flat response by `board_id` while preserving the backend's `due_date`-ascending order within each group (27.1)
    - `components/my-tasks/MyTasksList.tsx`: renders one heading per Board followed by its Cards; each Card entry shows title, due date, and `StalenessBadge` (27.4), linking to `/boards/<board_id>?card=<card_id>` (27.3, the existing Search Result navigation convention); renders "No tasks assigned to you yet." when `groups` is empty (27.5); `isLoading`/`error` drive the existing `LoadingState`/`ErrorState` (27.2)
    - `app/my-tasks/page.tsx`: calls `useAuthGuard()` (27.7) and renders `MyTasksList`
    - `components/shared/BoardSidebar.tsx`: add a "My Tasks" link (to `/my-tasks`) above the Board list, following the same icon+label row and minimize behavior every Board row already uses (27.6)
    - _Requirements: 27.1, 27.2, 27.3, 27.4, 27.5, 27.6, 27.7_
    - _Design: Components and Interfaces → My Tasks Page (Requirement 27); Board Navigation Sidebar → My Tasks link; Routing map_
    - Resolved 2026-11-27: implemented as designed, with one naming deviation from the task description — the hook returns `{ groups, isLoading, error, refetch }` (matching `useBoardDashboard`'s existing shape) rather than `{ cardsByBoard, status }`, for consistency with every other list-fetching hook in this codebase rather than inventing a second shape. New `types/myTasks.ts` (`MyTaskCard`, extending `CardSummary`). `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean; `/my-tasks` confirmed in the build's route list.
    - Resolved 2026-11-27 (follow-up): per direct user feedback (a screenshot of `/my-tasks` with no header/Sidebar), `app/my-tasks/page.tsx` now wraps its content in the new `components/shared/AppShell.tsx` (see Task 2.25's fourth follow-up) instead of its own bare `useAuthGuard()` call + "Back to Boards" link. Because `useMyTasks` is now called directly inside the page component — one level outside `AppShell`'s own guard, which only gates its `children` prop — `useMyTasks.fetchMyTasks` was changed to skip its request entirely while `token` is `null` (covering both an unauthenticated visit, before the redirect fires, and the brief pre-hydration window), rather than sending a request `AuthContext`'s global 401 handler would reject anyway. `npx tsc --noEmit`, `npx eslint .`, and `npx next build` all pass clean.

  - [ ]* 2.47 Write component test for My Tasks grouping and navigation
    - Assert Cards are grouped under the correct Board heading and ordered by `due_date` within each group; assert selecting a Card navigates to `/boards/<board_id>?card=<card_id>`; assert the empty-state message renders when the response is `[]`
    - _Requirements: 27.1, 27.3, 27.5_
    - Not implemented this round — no test runner is configured in this project yet.

  - [x] 2.48 Checkpoint - ensure the My Tasks Page integrates with the existing Sidebar, Search navigation convention, and error/toast mapping
    - Verify the Sidebar's new "My Tasks" link renders at every `isOpen` state consistently with Board rows; verify Card selection opens the right Card's Detail View on the right Board via the existing `?card=` mechanism with no change needed to `app/boards/[boardId]/page.tsx`; verify an unauthenticated visit to `/my-tasks` redirects to `/login` (27.7); ask the user if questions arise
    - _Requirements: 27_
    - _Design: Components and Interfaces → My Tasks Page (Requirement 27)_
    - Resolved 2026-11-27: confirmed by code review — the "My Tasks" link reuses the exact same conditional classes (`isOpen ? "px-2 py-2.5" : "justify-center px-0 py-2.5"`, label `hidden` when minimized) every Board row already uses; `MyTasksList`'s Card links point at `/boards/${boardId}?card=${card.id}`, the same route+query shape `app/boards/[boardId]/page.tsx`'s existing `useBoardViewController` effect already reads, so no change was needed there. **Not verified by driving an actual browser** — same pre-existing-dev-server limitation noted on Task 2.45.

  - [x] 2.49 Introduce `BaseBadge` and migrate the Card Detail Label chip to it
    - `components/shared/BaseBadge.tsx` (new): the shared `color`+`children` pill primitive described in design.md's Label Management section
    - `components/card-detail/CardDetailView.tsx`: replace the inline `rounded-full px-2 py-0.5 ...` Label-chip `<span>` with `<BaseBadge color={label.color as LabelColor}>{label.name}</BaseBadge>` — no visual or behavioral change, per `frontend.md` Styling Standards #6 ("No one-off reimplementations of shared primitives")
    - _Requirements: 12.10_
    - _Design: Components and Interfaces → Label Management (Requirement 12) → `BaseBadge`_
    - Resolved 2026-11-27: implemented exactly as designed. `npx tsc --noEmit` and `npx eslint .` pass clean; visually identical markup/classes to the span it replaced.

## Notes

- Tasks marked with `*` are optional (tests) and can be skipped for a faster MVP; core implementation tasks are never marked optional.
- Pure-logic property tests (Properties 1-6) use Jest + `fast-check` or Jest's fake timers, per the design's Testing Strategy; everything else is a component/interaction/E2E test, since most of this spec's acceptance criteria describe a UI gesture rather than a universally-quantified rule.
- Every feature component/page added from Task 2.17 onward owns exactly one feature hook (per the tightened Component Structure #6 rule from Task 2.18) rather than holding `useState`/`useEffect`/handlers directly in the component body.
- Tasks 2.19-2.24 implement Requirements 20-21, whose requirements.md/design.md were added in CHANGELOG V7 with tasks.md deliberately left un-updated at that time, per explicit user request to stop at spec and design for that round. Implemented 2026-11-26, per the user's later request to build Card Assignment, Notifications, and Board Filtering together.
- Task 2.6's note covers Requirement 7.7 (Hover Zoom Effect), added to requirements.md/design.md and implemented in code in the same round, ahead of this tasks.md update — recorded here for traceability since Task 2.6 itself predates that Requirement.
- Task 2.31 supersedes Task 2.10's original board-level Label management half (`LabelPanel`/`useBoardLabels`, now removed); Task 2.10 itself is left checked and in place for history, with a pointer to 2.31.
- Tasks 2.25-2.30 implement Requirements 22-23 (Board Navigation Sidebar, Global Search), whose requirements.md/design.md were added immediately before this tasks.md update, in the same round rather than a separate design-only round.
- Task 2.32 implements Requirement 9.8, added to requirements.md in the same round (CHANGELOG V18); it is a small, independent slice of the `due_date`/`assignee_id` "Pending dependency" the Overview has tracked since V17 for Requirement 24 — only the `due_date` half, needed to show it on the Board view now, not the filtering feature itself.
- Tasks 2.43-2.45 implement Requirement 26 (User Profile Page), added to requirements.md/design.md in the same round (CHANGELOG V20), per the user's explicit request to update the spec before any implementation — mirroring Requirement 15's single-round shape on the backend side rather than a separate design-only round.
- Tasks 2.46-2.48 implement Requirement 27 (My Tasks Page), added to requirements.md/design.md in the same round (CHANGELOG V21), paired with `task-management-backend` CHANGELOG V20's new `GET /api/cards/mine` endpoint. Task 2.49 (`BaseBadge`) is a design/implementation-only addition with no new Requirement — it replaces an existing one-off badge reimplementation in `CardDetailView` that was already covered by Requirement 12's Label-chip behavior.
- Tasks 2.33-2.38 implement Requirement 24 (Board Filtering), whose requirements.md/design.md section predates this tasks.md update (tracked as a "Pending dependency" since V17) but was left without task entries until now. Task 2.33 closes the `assignee_id` half of that pending dependency (the `due_date` half was already closed by Task 2.32); Tasks 1.13/2.6's `createCard`/`updateCard` optimistic paths and `boardTransforms.ts` are extended in place rather than duplicated. Tasks 2.34/2.36/2.38 implemented 2026-11-26 alongside Tasks 2.19-2.24 (Card Assignment, Notifications) in the same round.
- Tasks 2.39-2.42 implement Requirement 25 (Due Date Reminder), also left without task entries until now; the Reminder control rides along in `useCardDetailForm`/`CardDetailView` (Task 2.9) and the existing `useBoardDnd.updateCard` request rather than adding a new hook, component, or backend call of its own.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "1.4", "1.5", "1.6"] },
    { "id": 3, "tasks": ["1.7", "1.10"] },
    { "id": 4, "tasks": ["1.8", "1.11"] },
    { "id": 5, "tasks": ["1.9", "1.12"] },
    { "id": 6, "tasks": ["1.13"] },
    { "id": 7, "tasks": ["1.14", "1.15"] },
    { "id": 8, "tasks": ["1.16", "1.17"] },
    { "id": 9, "tasks": ["1.18"] },
    { "id": 10, "tasks": ["2.1"] },
    { "id": 11, "tasks": ["2.2", "2.3"] },
    { "id": 12, "tasks": ["2.4", "2.5"] },
    { "id": 13, "tasks": ["2.6"] },
    { "id": 14, "tasks": ["2.7"] },
    { "id": 15, "tasks": ["2.8", "2.9"] },
    { "id": 16, "tasks": ["2.10", "2.11", "2.12"] },
    { "id": 17, "tasks": ["2.13", "2.14"] },
    { "id": 18, "tasks": ["2.15"] },
    { "id": 19, "tasks": ["2.16"] },
    { "id": 20, "tasks": ["2.17"] },
    { "id": 21, "tasks": ["2.18"] },
    { "id": 22, "tasks": ["2.19", "2.20"] },
    { "id": 23, "tasks": ["2.21", "2.22", "2.23"] },
    { "id": 24, "tasks": ["2.24"] },
    { "id": 25, "tasks": ["2.25", "2.27"] },
    { "id": 26, "tasks": ["2.26", "2.28", "2.29"] },
    { "id": 27, "tasks": ["2.30"] },
    { "id": 28, "tasks": ["2.31"] },
    { "id": 29, "tasks": ["2.32"] },
    { "id": 30, "tasks": ["2.33"] },
    { "id": 31, "tasks": ["2.34"] },
    { "id": 32, "tasks": ["2.35", "2.36"] },
    { "id": 33, "tasks": ["2.37"] },
    { "id": 34, "tasks": ["2.38"] },
    { "id": 35, "tasks": ["2.39"] },
    { "id": 36, "tasks": ["2.40", "2.41"] },
    { "id": 37, "tasks": ["2.42"] }
  ]
}
```
