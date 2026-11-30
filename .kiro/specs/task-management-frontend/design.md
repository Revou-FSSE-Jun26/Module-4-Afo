# Design Document: Task Management Frontend

## Overview

This document describes the technical design of the frontend web client for a Kanban-style task management application, implementing Requirements 1-25 of `task-management-frontend`. The frontend is a Next.js (App Router) + TypeScript application, styled with Tailwind CSS, that consumes the REST API built in `task-management-backend`. All design decisions below follow the approved `frontend.md` steering document as binding; where a decision is not dictated by `frontend.md`, this document states the alternative considered and why it was rejected.

The client's own domain hierarchy mirrors the backend's: `Board -> Column -> Card`, with `Role` (`owner`/`member`/`viewer`) controlling which mutating controls render, and `Label`, `Comment`, and `Attachment` as satellite resources on a `Card`. Requirement 11 (drag-and-drop scope) and Requirement 15 (staleness indicator) are cross-cutting concerns layered on top of the Column/Card rendering rather than separate pages.

### Backend-API dependency note discovered during design

This is not a requirement of this spec (the backend's response shape is out of this spec's control), but it drives a concrete design decision below, so it is called out up front:

**`BoardResponseSchema`/`BoardDetailResponseSchema` do not include the current User's Role on that Board.** Only `GET /api/boards/<board_id>/members` (`MembershipResponseSchema`) returns a `role` per user, and Requirement 4.10 confirms any Role can call it. The frontend therefore derives "my Role on this Board" by fetching the member list alongside the Board detail and matching the current User's id, rather than reading a `role` field off the Board response directly; see "Role derivation" below.

> **Resolved dependency:** an earlier version of this design also noted that the backend's authentication token was opaque (`itsdangerous`-signed, no client-readable expiry). `task-management-backend` V4 switched the token to a JWT (RFC 7519, HS256, with registered `sub`/`iat`/`exp` claims), so the frontend now reads the token's own `exp` claim directly instead of tracking a separately-computed expiry estimate — see "Session persistence and token expiry" below.

> **Pending dependency (Requirements 24, 25):** Board Filtering (Requirement 24) needs `due_date` and `assignee_id` on every Card rendered on the Board page. The `due_date` half landed in CHANGELOG V18 (Requirement 9.8, below) once `task-management-backend` CHANGELOG V14 implemented its own Requirement 3.10 for `due_date`; `assignee_id` is dump-only on the backend's `CardSummarySchema` already but still isn't on this spec's own `CardSummary` type or consumed by `CardItem` — that half, and the rest of Requirement 24's filtering itself, remain unimplemented. The same backend round (`task-management-backend` Requirement 19) adds `reminder_lead_time_days` to both `CardResponseSchema` and `CardSummarySchema`, which Requirement 25 (Due Date Reminder) consumes the same way — also still unimplemented.

## Architecture

### Technology stack

| Concern | Choice | Why |
|---|---|---|
| Framework | Next.js, App Router, TypeScript | Mandated by `frontend.md` (Server/Client Component rules, `page.tsx` routing convention) |
| Styling | Tailwind CSS | Mandated by `frontend.md` Styling Standards |
| Global/shared state | React Context + `useState` only | `frontend.md` State Management #5 forbids Redux/Zustand/Jotai |
| Drag-and-drop | `@dnd-kit/core` + `@dnd-kit/sortable` | Only library considered that ships pointer, touch, *and* keyboard sensors out of the box, directly satisfying Requirement 11's input-parity (11.2) and keyboard-alternative (11.6) criteria without hand-rolling a second interaction path. `react-beautiful-dnd` was rejected: it is unmaintained and has no built-in keyboard sensor. |
| Data fetching | Native `fetch`, wrapped by a small typed client (`utils/apiClient.ts`) | No SWR/TanStack Query/axios added: `core.md` and `frontend.md` State Management #5 both favor minimal dependencies, and the app's fetch needs (board-scoped data, simple loading/error state) are already covered by the custom-hook pattern `frontend.md` State Management #1-#2 describes |
| Toasts | Hand-rolled `ToastContext` + `BaseToast` | No toast library added, same minimal-dependency reasoning; the app only needs a queue of dismissible messages |

### Project structure

The repository root already uses `app/` for the Flask backend package. To avoid colliding with that directory — and with Next.js's own App Router convention, which also wants a top-level `app/` — the frontend lives in its own `frontend/` directory at the repository root, as a self-contained Next.js project with its own `package.json`:

```text
frontend/
  app/
    layout.tsx                    # Root layout: wraps children in AuthProvider, ToastProvider
    globals.css
    (auth)/
      login/page.tsx              # Requirement 2
      register/page.tsx           # Requirement 1
    page.tsx                       # Board Dashboard (Requirement 4) — moved here from app/boards/page.tsx
    boards/
      layout.tsx                  # Thin wrapper around shared/AppShell.tsx (Requirement 3)
      page.tsx                    # Redirects to `/` (Requirement 4, CHANGELOG V24)
      [boardId]/
        page.tsx                  # Board page shell (Requirements 5-11, 15-17)
    profile/
      page.tsx                    # User Profile Page (Requirement 26)
    my-tasks/
      page.tsx                    # My Tasks Page (Requirement 27)
  components/
    shared/
      BaseButton.tsx
      BaseInput.tsx
      BaseModal.tsx                # dual modal/full-screen per Requirement 17.3
      AppShell.tsx                 # shared header + Sidebar + guard, used by app/boards/layout.tsx and directly by /profile, /my-tasks (Requirements 22, 26, 27)
      BaseBadge.tsx                # Requirement 12.10 (Label chip; replaces an inline duplicate in CardDetailView)
      BaseToast.tsx
      ConfirmDialog.tsx            # Requirements 5.3, 6.5, 7.3, 9.4, 11.2, 12.4
      LoadingState.tsx             # Requirement 18.1
      ErrorState.tsx               # Requirement 18.2
      NotificationBell.tsx         # Requirement 21.3
      NotificationPanel.tsx        # Requirement 21.4-21.7, 21.9
      BoardSidebar.tsx             # Requirement 22
      SearchBar.tsx                # Requirement 23.1, 23.10
      SearchResultsPanel.tsx       # Requirement 23.2-23.4, 23.6-23.8, 23.10
    auth/
      LoginForm.tsx
      RegisterForm.tsx
    account/
      ChangePasswordForm.tsx       # Requirement 19 (pre-existing; not previously listed in this tree)
      ProfileForm.tsx              # Requirement 26
    my-tasks/
      MyTasksList.tsx              # Requirement 27
    board-dashboard/
      BoardList.tsx
      CreateBoardForm.tsx
    board/
      BoardView.tsx                # DndContext owner
      BoardHeader.tsx              # rename/delete controls (Requirement 5)
      MemberPanel.tsx              # Requirement 6
      InviteMemberForm.tsx
      BoardFilterBar.tsx           # Requirement 24
    board-column/
      BoardColumn.tsx              # SortableContext per column (Requirement 8)
      AddColumnForm.tsx
    card-item/
      CardItem.tsx                 # sortable Card (Requirement 9, 10)
      StalenessBadge.tsx           # Requirement 15
    card-detail/
      CardDetailView.tsx           # Requirement 9.2-9.6, 25 (Reminder control lives in this same edit-mode form)
      CardLabelPicker.tsx          # Requirement 12 (toggle + full create/rename/recolor/delete popover; no board-level Label surface)
      AssigneePicker.tsx           # Requirement 20
      CardCommentThread.tsx        # Requirement 13
      CardAttachmentList.tsx       # Requirement 14
  hooks/
    useAuth.ts
    useBoardDashboard.ts
    useBoard.ts                    # wraps BoardContext consumption
    useBoardDnd.ts                 # Requirement 8, 10, 11
    useCardDetail.ts
    useToast.ts
    useAuthGuard.ts                 # BoardsLayout (Requirements 3.1, 3.2, 19)
    useGuestRedirect.ts             # GuestGuard (Requirement 3.3)
    useCreateBoardForm.ts           # CreateBoardForm (Requirements 4.5, 4.6)
    useBoardSettings.ts             # BoardHeader (Requirement 5)
    useBoardMembers.ts              # MemberPanel (Requirement 6)
    useInviteMemberForm.ts          # InviteMemberForm (Requirements 6.2, 6.3)
    useAddColumnForm.ts             # AddColumnForm (Requirements 7.1, 7.5)
    useBoardColumn.ts               # BoardColumn (Requirements 7-9, 11)
    useCardItem.ts                  # CardItem (Requirements 9.1, 9.4, 10.5, 11)
    useBoardViewController.ts       # BoardView (Requirements 5-11, 15, 16)
    useCardLabelPicker.ts           # CardLabelPicker (Requirement 12)
    useCardDetailForm.ts            # CardDetailView (Requirements 9.2-9.6, 17.3, 25)
    useCardCommentThread.ts         # CardCommentThread (Requirement 13)
    useCardAttachmentList.ts        # CardAttachmentList (Requirement 14)
    useLoginForm.ts                 # LoginForm (Requirement 2)
    useRegisterForm.ts              # RegisterForm (Requirement 1)
    useChangePasswordForm.ts        # ChangePasswordForm (Requirement 19)
    useCardAssigneePicker.ts        # AssigneePicker (Requirement 20)
    useNotificationPolling.ts       # NotificationProvider (Requirement 21.1, 21.2, 21.8)
    useNotificationPanel.ts         # NotificationPanel (Requirement 21.4-21.7, 21.9)
    useBoardSidebar.ts              # BoardSidebar (Requirement 22)
    useGlobalSearch.ts              # SearchProvider (Requirement 23)
    useBoardFilters.ts               # BoardFilterBar (Requirement 24)
    useProfileForm.ts                # ProfileForm (Requirement 26)
    useMyTasks.ts                     # MyTasksList (Requirement 27)
  context/
    AuthContext.tsx                # Requirement 2, 3, 26 (`updateUser` primitive)
    BoardContext.tsx                # Requirement 5-16 (board-scoped state)
    ToastContext.tsx                # Requirement 18
    NotificationContext.tsx        # Requirement 21 (session-scoped, not board-scoped)
    BoardSummaryContext.tsx         # Requirement 22 (session-scoped Board list, shared by Dashboard + Sidebar)
    SearchContext.tsx               # Requirement 23 (session-scoped search query/results)
  types/
    api.ts                          # ApiEnvelope<T>, ApiError
    auth.ts
    board.ts
    column.ts
    card.ts
    label.ts
    comment.ts
    attachment.ts
    membership.ts
    notification.ts                 # Requirement 21
    search.ts                       # Requirement 23
    filters.ts                      # Requirement 24
  utils/
    apiClient.ts
    errorMessages.ts                # Requirement 18.4
    dateUtils.ts                    # days_in_column formatting (Requirement 15.2)
    permissions.ts                  # Requirement 16 role-check matrix
```

### Rendering model: Server vs. Client Components under this auth model

`frontend.md` Component Structure #4 defaults to Server Components and promotes a component to Client only when its own body needs a browser hook or API. Because the authentication token lives in `localStorage` (via `AuthContext`, per `frontend.md` State Management #3) rather than an `httpOnly` cookie, there is no server-readable credential for a Server Component to use when fetching Board/Card data — the token simply does not exist on the server. Every page that calls `useAuth()` or `useBoard()` to read the token or make an authenticated request therefore legitimately earns `"use client"` under `frontend.md`'s own test ("a component earns `use client` only if its own body calls a hook that needs the browser"), including:

- `components/shared/AppShell.tsx` (reads `AuthContext` to guard the route — Requirement 3.2)
- `app/page.tsx` and `app/boards/[boardId]/page.tsx` (call `useBoardDashboard`/`useBoard`, which read the token)

Presentational pieces that only receive already-fetched data as props — `BoardColumn`, `CardItem` when not being dragged, `StalenessBadge` — remain Server-Component-eligible in isolation, but in practice render inside the Client boundary established by `BoardView` (which owns the `DndContext` and needs pointer/keyboard events), matching the precedent in `frontend.md`'s own `BoardView` example. The login and register pages are the only pages with no authenticated data dependency; their forms (`LoginForm`, `RegisterForm`) are Client Components because they hold input state and call `login`/`register`, while the surrounding `page.tsx` files stay thin.

### Custom hook convention (`frontend.md` Component Structure #6)

Every Client feature component owns exactly one feature hook, named for the feature it backs rather than mechanically prefixed with the component's own name, holding all of that component's `useState`/`useEffect`/validation/handler logic; the component itself only calls that hook, reads `myRole`/`labels` off `useBoard()` for a permission predicate (`canEditContent`, `canEditBoard`, `canManageMembers`), and renders. The one exception is a shared primitive in `components/shared/` whose entire body already is one thin, non-reusable interaction concern (`BaseModal`'s Escape-to-close, `UserMenu`'s open/outside-click state) — `ConfirmDialog`, `BaseToast`, and `BaseInput` fall in the same bucket and were already this small. This table is the Component → Hook mapping, covering both the data-fetching hooks already in place and the local-UI-state hooks added when this rule was tightened (CHANGELOG V6):

| Component/Page | Hook |
|---|---|
| `app/boards/layout.tsx` (`BoardsLayout`) | `useAuthGuard` |
| `components/auth/GuestGuard.tsx` | `useGuestRedirect` |
| `components/auth/LoginForm.tsx` | `useLoginForm` |
| `components/auth/RegisterForm.tsx` | `useRegisterForm` |
| `components/account/ChangePasswordForm.tsx` | `useChangePasswordForm` |
| `components/board-dashboard/CreateBoardForm.tsx` | `useCreateBoardForm` |
| `components/board/BoardHeader.tsx` | `useBoardSettings` |
| `components/board/MemberPanel.tsx` | `useBoardMembers` |
| `components/board/InviteMemberForm.tsx` | `useInviteMemberForm` |
| `components/board/BoardView.tsx` | `useBoardViewController` |
| `components/board-column/AddColumnForm.tsx` | `useAddColumnForm` |
| `components/board-column/BoardColumn.tsx` | `useBoardColumn` |
| `components/card-item/CardItem.tsx` | `useCardItem` |
| `components/card-detail/CardDetailView.tsx` | `useCardDetailForm` (+ `useCardDetail` for its data fetch) |
| `components/card-detail/CardLabelPicker.tsx` | `useCardLabelPicker` |
| `components/card-detail/CardCommentThread.tsx` | `useCardCommentThread` |
| `components/card-detail/CardAttachmentList.tsx` | `useCardAttachmentList` |
| `components/card-detail/AssigneePicker.tsx` | `useCardAssigneePicker` |
| `components/shared/NotificationPanel.tsx` | `useNotificationPanel` |
| `components/board/BoardFilterBar.tsx` | `useBoardFilters` |

### Routing map

| Route | Page | Auth | Primary data |
|---|---|---|---|
| `/login` | `app/(auth)/login/page.tsx` | public; redirects away if already authenticated (R3.3) | none |
| `/register` | `app/(auth)/register/page.tsx` | public; redirects away if already authenticated (R3.3) | none |
| `/` | `app/page.tsx` | protected (R3.2) | `GET /api/boards` |
| `/boards` | `app/boards/page.tsx` | — | Server Component, `redirect("/")` (legacy path, CHANGELOG V24) |
| `/boards/[boardId]` | `app/boards/[boardId]/page.tsx` | protected | `GET /api/boards/<id>`, `GET /api/boards/<id>/members`; an optional `?card=<id>` query param (set by Search Result navigation, Requirement 23.4) opens that Card's Detail View once the Board's data has loaded |
| `/profile` | `app/profile/page.tsx` | protected (R3, R26.7) | `PATCH /api/users/me` on submit only — the form is pre-populated from `AuthContext`, no `GET` on load (Requirement 26.1) |
| `/my-tasks` | `app/my-tasks/page.tsx` | protected (R3, R27.7) | `GET /api/cards/mine` on load (Requirement 27.1) |

### API client layer (`utils/apiClient.ts`)

A single typed function wraps every request, so response-envelope unwrapping and error mapping happen in exactly one place:

```ts
export interface ApiErrorShape {
  code: string;
  message: string;
  fields?: Record<string, string[]>;
}

export class ApiError extends Error {
  constructor(public code: string, message: string, public fields?: Record<string, string[]>, public status?: number) {
    super(message);
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  token?: string | null;
  body?: unknown;       // JSON-serialized unless `formData` is set
  formData?: FormData;  // used only by attachment upload (Requirement 14)
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (!options.formData) headers["Content-Type"] = "application/json";

  const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.formData ?? (options.body ? JSON.stringify(options.body) : undefined),
  });

  if (res.status === 204) return undefined as T;
  const body = await res.json();

  if (!res.ok) {
    const err: ApiErrorShape = body.error;
    throw new ApiError(err.code, err.message, err.fields, res.status);
  }
  return body.data as T;
}
```

Every hook (`useAuth`, `useBoard`, `useBoardDnd`, `useCardDetail`) calls `apiRequest` with the token read from `AuthContext`, catches `ApiError`, and maps it per the "Error Handling & Toast Mapping" table below — including the global rule in Requirement 2.6: any `ApiError` with `code === "AUTHENTICATION_REQUIRED"` is intercepted centrally (see "Session persistence and token expiry") to clear the Session and redirect to `/login`, rather than being re-implemented in each hook.

**Resolved dependency**: `fetch` runs from the browser against `NEXT_PUBLIC_API_BASE_URL` as a cross-origin request whenever the frontend and backend are served from different ports/hosts (e.g. local dev: frontend on `:3050`, backend on `:5050`), which requires the backend to send CORS headers for the frontend's origin — see `task-management-backend` CHANGELOG V5 for the `CORS_ORIGINS`/`Flask-Cors` addition this depends on (bugfix, 2026-11-14).

### Entity-relationship overview (client-side types)

```mermaid
erDiagram
    SESSION ||--o| USER : "holds"
    USER ||--o{ BOARD : "member of (via Role)"
    BOARD ||--o{ COLUMN : "contains"
    BOARD ||--o{ LABEL : "defines"
    BOARD ||--o{ MEMBERSHIP : "has"
    COLUMN ||--o{ CARD : "contains"
    CARD ||--o{ CARD_LABEL_REF : "tagged with"
    CARD ||--o{ COMMENT : "has"
    CARD ||--o{ ATTACHMENT : "has"
```

## Components and Interfaces

Each table below lists the backend endpoint(s) a feature area calls (per `task-management-backend`'s design.md) and the frontend requirement(s) it implements.

### Auth (Requirements 1, 2, 3)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `RegisterForm` | `POST /api/auth/register` | 1 |
| `LoginForm` | `POST /api/auth/login` | 2 |
| `useAuth` (backed by `AuthContext`) | both above, plus attaches token to every other call | 2, 3 |
| `app/boards/layout.tsx` (`AuthGuard`) | none (reads `AuthContext` only) | 3.2 |

`RegisterForm`/`LoginForm` validate client-side using the same bounds as the backend's Marshmallow schemas (name 1-100 chars, email valid format, password 8-128 chars at registration) before calling `apiRequest`, satisfying Requirements 1.2/2.3 without a round trip; a 400 `VALIDATION_ERROR` response is still handled (e.g. if the client and server validators ever disagree) by mapping `error.fields` onto the same inline message slots.

### Board Dashboard (Requirement 4)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `BoardList` | `GET /api/boards` | 4.1-4.4 |
| `CreateBoardForm` | `POST /api/boards` | 4.5, 4.6 |
| `useBoardDashboard` | both above | 4 |

`app/page.tsx` wraps its content in the shared `AppShell` (header + Board Navigation Sidebar, Requirement 22), the same pattern `/profile`/`/my-tasks` use — moved here from `app/boards/page.tsx` per direct user request, since `/boards` is a redirect now (CHANGELOG V24). `useBoardDashboard` reads `BoardSummaryContext`, which `AppShell` only provides to its own `children`; calling the hook directly in the page component (an ancestor of `AppShell` in the render tree, not a descendant of its internal `BoardSummaryProvider`) throws `"useBoardSummary must be used within a BoardSummaryProvider"` — caught by `npx next build`'s static-generation pass, not by `tsc`/`eslint`, since it's a runtime tree-shape issue rather than a type error. The fix: a small `DashboardContent` child component (defined in the same file) calls `useBoardDashboard` and renders `CreateBoardForm`/`BoardList`; `BoardDashboardPage` itself only returns `<AppShell><DashboardContent /></AppShell>`, deferring the hook call until React actually mounts `DashboardContent` inside `AppShell`'s own provider tree. This same rule — any hook reading `BoardSummaryContext`/`SearchContext`/`NotificationContext` must live in a component rendered *as* `AppShell`'s `children`, never in the page component that calls `<AppShell>` itself — applies to any future top-level page needing those contexts; `useAuth()` (mounted at the root layout, above `AppShell` entirely) has no such restriction, which is why `/profile`/`/my-tasks` never hit it.

### Board Page Shell, Settings, and Membership (Requirements 5, 6)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `BoardView` (top-level Client Component, owns `DndContext` and `BoardProvider`) | `GET /api/boards/<id>`, `GET /api/boards/<id>/members` | 5, 6, 15, 16 |
| `BoardHeader` | `PATCH /api/boards/<id>`, `DELETE /api/boards/<id>` | 5 |
| `MemberPanel` | `GET .../members` | 6.1 |
| `InviteMemberForm` | `POST .../members` | 6.2, 6.3 |
| member row controls | `PATCH .../members/<user_id>`, `DELETE .../members/<user_id>` | 6.4-6.6 |

### Role derivation

`useBoard(boardId)` issues both `GET /api/boards/<id>` and `GET /api/boards/<id>/members` on mount (in parallel, via `Promise.all`), then computes:

```ts
const myRole = members.find((m) => m.user_id === currentUser.id)?.role ?? null;
```

`myRole` is stored in `BoardContext` alongside the Board's Columns/Cards and re-derived every time the member list is re-fetched, satisfying Requirement 16.2 ("if the current User's Role changes... reflect it the next time the Board's data is re-fetched"). `utils/permissions.ts` exports pure functions consumed by every component that conditionally renders a mutating control:

```ts
export type Role = "owner" | "member" | "viewer";

export const canEditBoard = (role: Role | null) => role === "owner";
export const canManageMembers = (role: Role | null) => role === "owner";
export const canEditContent = (role: Role | null) => role === "owner" || role === "member";
// canEditContent gates: columns (R7), card CRUD (R9), card move (R10), drag (R11),
// labels (R12), comments (R13 add/delete-by-author still applies on top), attachments (R14)
```

### Column Management, Reordering, Card Management, Move, and Drag-and-Drop Scope (Requirements 7, 8, 9, 10, 11)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `BoardColumn` + `AddColumnForm` | `POST/PATCH/DELETE .../columns[/<id>]` | 7 |
| `useBoardDnd` reorder path | `PATCH .../columns/<id>/position` | 8, 11 |
| `CardItem` + add-Card control | `POST/PATCH/DELETE .../cards[/<id>]` | 9 |
| `useBoardDnd` move path | `PATCH /api/boards/<id>/cards/<card_id>/move` | 10, 11 |

**Due Date on the Board-view Card entry (Requirement 9.8).** `CardItem` renders `card.due_date` (now present on `CardSummary`/`BoardCardState` per `task-management-backend` CHANGELOG V14's Requirement 3.10) as a plain `Due {date}` text label, the same ISO-string format `CardDetailView` already uses for its own `due date` label — no new formatting/parsing utility is introduced. It renders as its own line directly below the title — smaller (`text-[10px]`) than the Staleness-badge/comment-count row's `text-xs`, so it reads as a secondary detail rather than competing with the title for attention — rather than inline in that row (CHANGELOG V19). It needs no fetch or hook of its own: `due_date` arrives with the rest of `BoardContext`'s Board-detail fetch, and `optimisticallyUpdateCard`/`confirmedCardFields`/the create-Card placeholder in `utils/boardTransforms.ts`/`hooks/useBoardDnd.ts` were extended to carry it through Card create/update, matching how every other `CardSummary` field already flows through those three spots.

Both reorder/move backend endpoints require a `version` integer (optimistic-locking field on `Column`/`Card`); `BoardContext` stores each Column's and Card's `version` as returned by the last successful fetch or mutation, and `useBoardDnd` always sends the locally-held `version` with a reorder/move request. A `409 STALE_POSITION` response (someone else moved the same item first) is handled like any other failed Optimistic Update — revert, Toast — but additionally triggers a background re-fetch of the Board so the local `version`s are current for the User's next drag, per the "Error Handling & Toast Mapping" table.

**Column Hover Zoom Effect (Requirement 7.7).** `BoardColumn`'s own root element (the one shared wrapper every Column instance renders through, per `frontend.md` Styling Standards #5) carries a resting `scale-100` and a `hover:scale-[1.02]` Tailwind class, paired with `transition-transform duration-200 ease-out` so the scale change animates instead of snapping — the `transform`/`transition` pairing is purely visual and needs no new state in `useBoardColumn`. While `useSortable` reports the Column as the active drag item (the same `isDragging` flag `useBoardColumn` already reads for Requirement 8's drag styling), the hover classes are omitted so the Hover Zoom Effect never fights the drag transform dnd-kit applies to the same element. Because the effect is driven entirely by the CSS `:hover` pseudo-class, it naturally only engages for pointer input with a sustained hover state (mouse/trackpad) and not touch, satisfying 7.7's touch exclusion without a `pointer: coarse` media-query check in JS.

### Label Management (Requirement 12)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `BoardContext`'s own fetch-on-mount | `GET /api/boards/<id>/labels` (parallel with the Board detail and member requests) | 12.7 |
| `CardLabelPicker` + `useCardLabelPicker` | `POST/PATCH/DELETE /api/boards/<id>/labels[/<label_id>]`, `POST/DELETE .../cards/<card_id>/labels[/<label_id>]` | 12.1-12.6, 12.8, 12.9 |
| `CardItem` | none — resolves `card.label_ids` against `BoardContext.labels` | 12.10 |

There is no board-level Label management surface (12.9) — a prior `LabelPanel`/`useBoardLabels` pair, reachable from a "Labels" button in the Board page's header, was removed and replaced entirely by `CardLabelPicker`, per the user's own request that Label management live only where a Card is edited. `BoardContext` previously had no way to populate `labels` beyond Labels created in the current browser session (no list endpoint existed); it now fetches `GET /api/boards/<id>/labels` in the same `Promise.all` as the Board detail and member requests (12.7), so `labels` is always a complete, Board-wide list from the moment the page loads, and the Card Detail View's read-only Label chips (rendered for every Role, not just `owner`/`member`) resolve correctly even for a Label created in an earlier session.

`CardLabelPicker` is a popover opened from a "Labels" button in the Card Detail View (rendered only for `owner`/`member`, per 12.5/12.9), with two views held in `useCardLabelPicker`:
- **List view** (default): a search input filtering `BoardContext.labels` by name, then one row per matching Label — a checkbox plus a full-width colored bar (`LABEL_COLOR_CLASSES[label.color]`) toggling `useBoardDnd.assignLabel`/`removeLabel` for the current Card (12.3), and a pencil button switching to the editor view for that Label (12.8) — followed by a "Create a new label" control switching to the editor view for a new one (12.1).
- **Editor view**: a live color-filled preview of the name being typed, a name field (client-side bounds matching `CreateLabelSchema`/`UpdateLabelSchema`: 1-50 non-whitespace-only characters, 12.4), and a grid of the Board's predefined color swatches (`ALLOWED_LABEL_COLORS`) to pick from. Submitting calls `useBoardDnd.createLabel` (new Label) or the new `updateLabel` (existing Label, 12.8) and returns to the list view; a "Delete" control (existing Labels only) opens a `ConfirmDialog` — the same shared component `LabelPanel` used to call — calling `useBoardDnd.deleteLabel` on confirm (12.2).

The popover's open/closed state follows the same outside-click/Escape-to-close pattern `useGlobalSearch` already uses for its results panel (a `containerRef` the component attaches to its wrapping element), and resets to the list view whenever it closes by any path, so reopening it never shows a stale editor. For the `viewer` Role, `CardDetailView` renders only the read-only colored chips and never mounts `CardLabelPicker` at all (12.5).

`useBoardDnd.updateLabel(labelId, name, color)` follows the same optimistic-apply/revert-on-`catch` shape as every other Board mutation: `optimisticallyUpdateLabel` (new in `utils/boardTransforms.ts`) merges the draft `name`/`color` onto the matching Label immediately, `PATCH /api/boards/<id>/labels/<label_id>` is sent, and the existing `applyConfirmedLabel` helper (already used by `createLabel`'s create-then-reconcile step) merges the confirmed response back on success — reused as-is here since matching by a Label's own existing id is exactly the same operation as matching by a temp id, just with no id to reconcile.

`CardItem` (the Column's own per-Card entry) renders each of `card.label_ids`, resolved against `BoardContext.labels`, as a small colored bar above the title — color only, no name, matching a compact board-view Label style rather than `CardDetailView`'s full name+color chip (12.10). It needs no fetch or hook of its own: `card.label_ids` and `BoardContext.labels` are both already live state, so a toggle made through `CardLabelPicker` (which mutates the same `BoardContext.columns`) is reflected here on the next render with no extra wiring.

**`BaseBadge` (new shared primitive, added this round).** `CardDetailView`'s name+color Label chip (12.10's full chip, quoted above) currently repeats its own `rounded-full px-2 py-0.5 text-xs font-medium ...` Tailwind classes inline rather than going through a shared component — exactly the kind of one-off reimplementation `frontend.md`'s "Shared components" rule (§7) and its "No one-off reimplementations of shared primitives" rule (Styling Standards #6) flag everywhere else a primitive repeats its own styling per call site (`BaseButton`, `BaseModal`). `components/shared/BaseBadge.tsx` is added as that chip's shared home:

```ts
export function BaseBadge({ color, children }: { color: LabelColor; children: React.ReactNode }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium text-foreground ${LABEL_COLOR_CLASSES[color]}`}>
      {children}
    </span>
  );
}
```

`CardDetailView`'s Label-chip `<span>` is replaced with `<BaseBadge color={label.color as LabelColor}>{label.name}</BaseBadge>`, with no visual change — same classes, same markup shape, now defined once. This is a design/implementation addition only (no requirements.md change): Requirement 12's Glossary entry for Label already specifies "rendered as a colored chip," and `BaseBadge` is simply how that chip is now implemented, the same relationship `BaseButton`/`BaseModal` already have to the requirements that use them. `CardItem`'s and `BoardFilterBar`'s own colored bars/dots are a different shape (a plain color swatch, no text, no padding) and are intentionally left as-is — they are not instances of the same "pill with text" pattern `BaseBadge` standardizes.

### Account Menu and Password Change (Requirement 19)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `UserMenu` (`components/shared/UserMenu.tsx`) | none — pure UI, renders `AuthContext`'s `user.name` | 19.1, 19.2 |
| `ChangePasswordForm` (`components/account/ChangePasswordForm.tsx`) + `useAuth.changePassword` | `PATCH /api/users/password` | 19.3-19.7 |

`UserMenu` renders in `app/boards/layout.tsx`'s top bar next to (not inside) the existing "Log out" button — the two stay separate controls, per the user's own choice when this feature was scoped, rather than consolidating logout into the new menu. It takes its items as `children` (`UserMenuItem`, a styled `role="menuitem"` button) so the one initial item, "Reset Password", doesn't require the component itself to change when a future item is added. Clicking the name toggles a `role="menu"` panel closed again on outside click or `Escape` — the same Escape-listener pattern `BaseModal` already uses, so there are now two independent implementations of that one behavior rather than factoring it out, since `BaseModal`'s version is tied to its backdrop/full-screen layout and would need to grow backdrop-less variants to be shared as-is.

"Reset Password" opens `ChangePasswordForm` inside the existing `BaseModal`, built the same way as `components/auth/RegisterForm.tsx`: client-side validates the new password's length (8-128) and that it matches its confirmation before sending anything (19.6); on submit, calls `useAuth.changePassword({ current_password, new_password })`, which `PATCH`es `/api/users/password` and returns the updated User (reusing `UserResponseSchema`, discarded here — the form doesn't need to re-render any displayed field). On success: a "Password updated." Toast and the modal closes (19.4). On failure: `AUTHENTICATION_FAILED` is shown inline on the current-password field using the backend's own `message` (not the generic login-page wording — see the Error Handling & Toast Mapping table below); `VALIDATION_ERROR` is shown inline per field via `getErrorFields`; anything else goes through `showErrorToast`.

### Card Assignment (Requirement 20)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `AssigneePicker` (rendered inside `CardDetailView`) | `PATCH .../cards/<card_id>` with `{ assignee_id }` | 20 |

`AssigneePicker` renders a `<select>`-style control listing `BoardContext`'s current member list (name + email, same data `MemberPanel` already renders) plus an "Unassigned" option, pre-selected to the Card's `assignee_id`. `useCardAssigneePicker` follows the same optimistic-update-with-revert shape as every other `BoardContext` mutation (`frontend.md` State Management #4): it updates the Card's `assignee_id` in `BoardContext` immediately (20.2), calls `apiRequest`, and on failure restores the previous `assignee_id` and shows a Toast (20.3). `canEditContent(myRole)` (the same predicate already gating Card edit controls) gates whether the control renders at all (20.1, 20.5); `CardItem` renders the assigned member's initials from the same `assignee` data already present on the Card, with no additional fetch (20.4).

### Notifications (Requirement 21)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `NotificationProvider` (`NotificationContext.tsx`, mounted in `app/boards/layout.tsx` alongside `AuthGuard`) | `GET /api/notifications/unread-count` (polled) | 21.1, 21.2, 21.3, 21.8 |
| `NotificationBell` | none — reads `NotificationContext` only | 21.3 |
| `NotificationPanel` + `useNotificationPanel` | `GET /api/notifications`, `PATCH .../<id>/read`, `PATCH /api/notifications/read-all` | 21.4-21.7, 21.9 |

**The polling timer and its cleanup (Requirement 21.1, 21.2, 21.8)** are the core of this feature and live entirely in one hook, `useNotificationPolling`, called once by `NotificationProvider`:

```ts
export function useNotificationPolling(token: string | null, intervalMs = 30000) {
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!token) {
      setUnreadCount(0);
      return; // no Session: don't start a timer at all
    }

    let cancelled = false;
    async function poll() {
      try {
        const { unread_count } = await apiRequest<{ unread_count: number }>(
          "/api/notifications/unread-count",
          { token }
        );
        if (!cancelled) setUnreadCount(unread_count);
      } catch {
        // Requirement 21.8: leave the last known count, retry next interval, no Toast
      }
    }

    poll(); // immediate fetch so the badge isn't stale for a full interval after login
    const timerId = setInterval(poll, intervalMs);

    return () => {
      cancelled = true;
      clearInterval(timerId); // Requirement 21.2: always clears before any re-run or unmount
    };
  }, [token, intervalMs]);

  return { unreadCount, setUnreadCount };
}
```

This single `useEffect` satisfies Requirement 21.2 by construction: React runs the cleanup function — which calls `clearInterval(timerId)` — before every re-run of the effect (i.e. whenever `token` changes, including the login → logout and token-expiry-triggered-clear transitions `AuthContext` already drives) and on unmount, so at most one `setInterval` timer is ever live for a given `NotificationProvider` instance, and no poll request is ever sent after the owning Session ends or the component unmounts. The `cancelled` flag additionally guards against a poll that was already in flight when `token` changed from updating state for the Session that just ended. `setUnreadCount` is also exposed so `useNotificationPanel`'s mark-read/mark-all-read actions can update the badge immediately (21.5, 21.6) without waiting for the next poll.

`NotificationProvider` wraps `useNotificationPolling(token)` together with the open/closed state of the Notification Panel, exposing `{ unreadCount, isPanelOpen, openPanel, closePanel, decrementUnread, setUnreadCount }` via `NotificationContext`; `NotificationBell` reads only `unreadCount` and `openPanel` (no hook of its own, per the Component Structure #4 "reads an already-derived value" allowance). `useNotificationPanel` (backing `NotificationPanel`) fetches the list on open (21.4), and on a mark-read/mark-all action calls the corresponding endpoint, updates the clicked Notification's local read state, and calls `NotificationContext`'s `decrementUnread`/`setUnreadCount(0)` so the badge updates without waiting for the next scheduled poll (21.5, 21.6); on a Notification referencing a Board/Card the User can no longer reach (a `*_NOT_FOUND` response following navigation), it shows a Toast instead of navigating (21.7).

### Board Navigation Sidebar (Requirement 22)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `BoardSummaryProvider` (`BoardSummaryContext.tsx`, mounted in `components/shared/AppShell.tsx` alongside the route guard/`NotificationProvider`) | `GET /api/boards` | 22.1, 22.4, 22.7 |
| `BoardSidebar` + `useBoardSidebar` | none — reads `BoardSummaryContext` only | 22.1-22.3, 22.5, 22.8, 22.9 |
| `CreateBoardForm` (reused inside the Sidebar's own `BaseModal` trigger) | `POST /api/boards` | 22.6 |

The Board Dashboard's Board list (Requirement 4) and the Sidebar need the identical data — every Board the User belongs to — on every protected page at the same time (the Sidebar renders on the Dashboard, every Board page, `/profile`, and `/my-tasks`, per the updated 22.1), so the fetch is lifted out of `useBoardDashboard` into a session-scoped `BoardSummaryContext`, mounted once in `components/shared/AppShell.tsx` the same way `NotificationProvider` already is:

```ts
export interface BoardSummary {
  id: string;
  name: string;
}

interface BoardSummaryContextValue {
  boards: BoardSummary[];
  isLoading: boolean;
  error: ApiError | null;
  refresh: () => Promise<void>;
  upsertBoard: (board: BoardSummary) => void;  // local patch after create/rename
  removeBoard: (boardId: string) => void;       // local patch after delete
}
```

`useBoardDashboard` (Requirement 4) is refactored to read `boards`/`isLoading`/`error` from this context instead of issuing its own `GET /api/boards`, so Requirement 4's existing behavior (loading/error/empty states, 4.1-4.4) is unchanged from the User's perspective — only the fetch's owner moves. `BoardHeader`'s rename (`useBoardSettings`, Requirement 5.1) and delete (Requirement 5.4) handlers, and `CreateBoardForm`'s submit handler (`useCreateBoardForm`, Requirement 4.5), each call `BoardSummaryContext`'s `upsertBoard`/`removeBoard` immediately alongside their existing `BoardContext`/Dashboard-list updates, so the Sidebar reflects a create/rename/delete without a page reload or a second fetch (22.7) — the same "one Optimistic Update, two consumers" shape `BoardContext` already uses for Columns/Cards within a single Board.

`BoardSidebar` renders in `components/shared/AppShell.tsx`, to the left of `<main>`, and reads the active Board's id via `useParams<{ boardId?: string }>()` (present on `/boards/[boardId]`, absent everywhere else — `/`, `/boards`, `/profile`, `/my-tasks`) to apply the highlighted style to the matching entry (22.2); selecting any other entry is a plain `next/link` `<Link href={\`/boards/\${board.id}\`}>` (22.3). Loading/error/empty states reuse `LoadingState`/`ErrorState`/the Dashboard's own empty-state copy (22.4, 22.5), and the Sidebar's own "Create board" row opens `CreateBoardForm` inside a `BaseModal`, the same component Requirement 4.5/4.6 already validates against, rather than a second implementation (22.6).

**My Tasks link (Requirement 27.6, added this round).** `BoardSidebar` renders one more icon+label row, "My Tasks" (`<Link href="/my-tasks">`), above the Board list and below the header — a fixed entry, not sourced from `BoardSummaryContext`, so it needs no loading/error state of its own and is unaffected by `isOpen`'s minimize/expand behavior other than hiding its label the same way a Board row's label hides (22.9's existing mechanism).

Each Board entry (and the "Create board" control) renders as an icon+label row — a fixed `BoardIcon`/`PlusIcon` (local inline SVGs; no icon package is installed) followed by the name — and the minimize toggle is a boxed chevron button (`ChevronIcon`, flips left/right with `isOpen`), per a reference screenshot the user supplied of a generic sidebar with this icon-row and boxed-chevron style. Every Board row uses the same fixed glyph rather than a per-Board initial, matching that reference's one-icon-per-row-type look; the icons are purely decorative (`aria-hidden`), with the Board's name (or "Create board") carrying the row's accessible name as before.

**Responsive collapse and manual minimize (22.8, 22.9).** `useBoardSidebar` holds one `isOpen` boolean, initialized from `window.matchMedia("(min-width: 768px)").matches` on mount (expanded at/above the `md:` breakpoint, minimized below it, matching the `768px` threshold the "Responsive Layout" section below already uses) — this initialization is the *default*, not the only way `isOpen` changes. `BoardSidebar` owns both directions itself, with no state or toggle button in `app/boards/layout.tsx`, and renders as a single `<aside>` at every viewport size — never an overlay/backdrop/slide-over — whose own `width` animates between `16rem` (expanded) and `52px` (minimized, a narrow icon rail) via a `transition-[width]` CSS transition, following the width-transition pattern from the user's own reference snippet (`.sidebar { width: 180px; transition: width .2s ease } .sidebar.collapsed { width: 52px }`). A toggle button inside the Sidebar's own header ("«" expanded / "»" minimized) calls `toggle()` at any viewport size (22.9); it is always reachable because it never leaves the rail. While minimized, per-Board name labels and the header title/"+ Create board" label are hidden with `hidden` (not faded) so they disappear instantly while the width keeps animating — mirroring the reference snippet's `.collapsed .nav-label { display: none }` — and each Board entry instead renders a compact per-Board icon (its name's first letter) so every Board stays reachable at either width; `whitespace-nowrap` on each label prevents it from wrapping mid-transition. The page's content area simply reclaims the freed width when minimized, since the Sidebar stays in normal flow at every size. Keeping both the toggle and the width/label state inside `BoardSidebar`/`useBoardSidebar` — rather than splitting it into the layout's header — keeps this feature's entire state in one component/hook pair, per the Custom hook convention.

### Global Search (Requirement 23)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `SearchProvider` (`SearchContext.tsx`, mounted in `app/boards/layout.tsx` alongside `BoardSummaryProvider`) | `GET /api/search?q=<query>` (debounced) | 23.2, 23.5, 23.6, 23.7, 23.9 |
| `SearchBar` | none — reads/writes `SearchContext` only | 23.1, 23.10 |
| `SearchResultsPanel` | none — reads `SearchContext` only | 23.2-23.4, 23.6-23.8, 23.10 |

`useGlobalSearch` (the one hook backing `SearchProvider`, per the Notifications feature's own `NotificationProvider`/`useNotificationPolling` split above) owns the raw input value, a debounced copy of it, and the fetched results:

```ts
export function useGlobalSearch(token: string | null, debounceMs = 300) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setError(null);
      setIsOpen(false);
      return; // Requirement 23.5: no request, no panel, for empty/whitespace-only input
    }
    setIsOpen(true);
    const timerId = setTimeout(async () => {
      setIsLoading(true);
      try {
        const data = await apiRequest<SearchResults>(`/api/search?q=${encodeURIComponent(trimmed)}`, { token });
        setResults(data);
        setError(null);
      } catch (err) {
        setError(err as ApiError);
      } finally {
        setIsLoading(false);
      }
    }, debounceMs); // Requirement 23.9: at most one request per 300ms of typing

    return () => clearTimeout(timerId);
  }, [query, token, debounceMs]);

  return { query, setQuery, results, isLoading, error, isOpen, close: () => setIsOpen(false) };
}
```

A `setTimeout` restarted on every `query` change (cleared by the effect's own cleanup before the next keystroke's effect runs) gives the debounce without a new dependency, the same `useEffect`-cleanup-as-cancellation shape `useNotificationPolling` already uses for its timer (23.9). `SearchResultsPanel` renders `results` as four labeled sections — Boards, Columns, Cards, Comments — each entry showing the location text built from the fields `SearchResultSchema` already nests per the backend design (a Card entry renders `"<column_name> · <board_name>"` under its title; a Comment entry renders its snippet with `"<card_title> · <column_name> · <board_name>"` underneath — Requirement 23.3). Selecting an entry calls `router.push` to `/boards/<board_id>` for a Board or Column result, and to `/boards/<board_id>?card=<card_id>` for a Card or Comment result (23.4); `useBoardViewController` (already the hook owning `BoardView`'s mount-time data fetch) reads a `card` search param via `useSearchParams()` once the Board's Columns/Cards have loaded and, if that id matches a Card on the Board, opens its Card Detail View the same way selecting the Card directly would (Requirement 9.2) — read once on mount, not re-applied on every re-render, so dismissing the Card Detail View doesn't reopen it.

Closing the panel (23.10) follows the same outside-click/Escape pattern `UserMenu`/`BaseModal` already use, calling `close()` without touching `query`, so the input text is still there if the User reopens results by typing further or refocusing the field.

### Types for Search (`types/search.ts`)

```ts
export interface BoardSearchResult { id: string; name: string; }
export interface ColumnSearchResult { id: string; name: string; board_id: string; board_name: string; }
export interface CardSearchResult {
  id: string; title: string;
  column_id: string; column_name: string;
  board_id: string; board_name: string;
}
export interface CommentSearchResult {
  id: string; snippet: string;
  card_id: string; card_title: string;
  column_id: string; column_name: string;
  board_id: string; board_name: string;
}
export interface SearchResults {
  boards: BoardSearchResult[];
  columns: ColumnSearchResult[];
  cards: CardSearchResult[];
  comments: CommentSearchResult[];
}
```

### Board Filtering (Requirement 24)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `BoardFilterBar` + `useBoardFilters` | none — filters the Board's already-fetched `BoardContext` state client-side | 24 |

**Prerequisite (see the "Pending dependency" note in Overview).** `types/board.ts`'s `CardSummary` still needs `assignee_id: string | null` (matching `task-management-backend`'s `CardSummarySchema`, which already dumps it); `BoardCardState` (the `CardSummary` alias `BoardContext`'s live state uses) will then carry it with no extra fetch, finally wiring up `assignee_id` for `CardItem`'s own Requirement 20.4 rendering, which this spec had already described but the shape never carried. The `due_date` half of this prerequisite is already done — CHANGELOG V18 added `due_date: string | null` to `CardSummary` for Requirement 9.8 ahead of this Requirement 24 work, so Board Filtering's due-date category can consume it directly rather than adding it itself.

`useBoardFilters(columns: BoardColumnState[], labels: Label[], members: Membership[], currentUserId: string | null)` is a pure, client-only hook — it reads `BoardContext`'s `columns`/`labels` and `AuthContext`'s `user.id` (passed in by `BoardFilterBar`'s caller, `BoardView`) but never calls `apiRequest` and never writes back into `BoardContext`:

```ts
export type DueDateFilterOption = "overdue" | "due_today" | "due_this_week" | "no_due_date";

export interface BoardFilterSelection {
  memberIds: Set<string>;       // board member ids; "unassigned" and "assigned_to_me" are reserved pseudo-ids
  dueDateOptions: Set<DueDateFilterOption>;
  labelIds: Set<string>;
}

export function useBoardFilters(columns: BoardColumnState[], currentUserId: string | null) {
  const [selection, setSelection] = useState<BoardFilterSelection>({
    memberIds: new Set(), dueDateOptions: new Set(), labelIds: new Set(),
  });

  // Reset every selection when the Board changes (Requirement 24.9) — see
  // "BoardFilterBar is remounted per Board" note below for why this needs
  // no explicit boardId-watching effect of its own.

  function isCardVisible(card: BoardCardState): boolean {
    const memberMatch = selection.memberIds.size === 0 || matchesMember(card, selection.memberIds, currentUserId);
    const dueDateMatch = selection.dueDateOptions.size === 0 || matchesDueDate(card.due_date, selection.dueDateOptions);
    const labelMatch = selection.labelIds.size === 0 || card.label_ids.some((id) => selection.labelIds.has(id));
    return memberMatch && dueDateMatch && labelMatch; // Requirement 24.5: AND across categories, OR within one
  }

  const activeFilterCount = selection.memberIds.size + selection.dueDateOptions.size + selection.labelIds.size;

  return { selection, toggleMember, toggleDueDateOption, toggleLabel, clearAll, isCardVisible, activeFilterCount };
}
```

`matchesMember` treats the reserved id `"unassigned"` as "`card.assignee_id === null`" and `"assigned_to_me"` as "`card.assignee_id === currentUserId`" (Requirement 24.2); every other selected id is matched against `card.assignee_id` directly, so selecting a named member alongside "Assigned to me" still combines with OR as Requirement 24.5 requires. `matchesDueDate` compares `card.due_date` (a `YYYY-MM-DD` string, parsed once per call) against "today" using the same local-timezone "today" `dateUtils.ts` already computes for Requirement 15's staleness formatting, so "Due today"/"Overdue"/"Due this week" agree with whatever the User's own clock considers "today" (Requirement 24.3); "No due date" matches `card.due_date === null`.

**Where filtering is applied.** `BoardFilterBar` is rendered by `BoardView` (not `app/boards/[boardId]/page.tsx`, so it is naturally remounted — and `useBoardFilters`'s state reset to empty — every time the `[boardId]` route param changes, satisfying Requirement 24.9 with no extra effect). `useBoardViewController` calls `useBoardFilters(effectiveColumns, user?.id ?? null)` and, for each Column it hands to `BoardColumn`, passes `cards={column.cards.filter(isCardVisible)}` alongside a new `hasHiddenCards={column.cards.length > 0 && filtered.length === 0}` boolean; `BoardColumn` renders its usual empty-state copy only when `column.cards.length === 0`, and a distinct "No cards match the current filters" message when `hasHiddenCards` is true (Requirement 24.7) — both read directly off props, no new hook needed in `BoardColumn` itself. A hidden Card is excluded from the array `BoardColumn`'s `SortableContext` renders entirely, which is what makes it non-draggable for free (Requirement 24.10): dnd-kit only wires up sortable items it actually renders.

`BoardFilterBar` itself is a popover (same outside-click/Escape-to-close pattern as `CardLabelPicker`/`SearchResultsPanel`) with three checkbox groups (Member, Due Date, Label) built from `BoardContext.labels`/the member list `MemberPanel` already fetches, a numeric badge showing `activeFilterCount`, and a "Clear filters" button calling `clearAll()` (Requirement 24.8). It renders for every Role (24.1) since it never shows a mutating control — reading `myRole` is not even necessary here, unlike every other Board-page feature component.

### Due Date Reminder (Requirement 25)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| Reminder control inside `CardDetailView`'s existing edit-mode form | `PATCH .../cards/<card_id>` with `{ ..., reminder_lead_time_days }`, same request as the title/description/due_date edit | 25 |

Reminder Lead Time is deliberately **not** a separate always-live control like `AssigneePicker` — it is coupled to `due_date` by the backend's own cascade-clear rule (`task-management-backend` R19.4), and `due_date` itself already only commits when the surrounding edit-mode form (title/description/due_date, Requirement 9.3) is submitted. Splitting Reminder into its own instantly-committing picker would let a User set a Reminder against a `due_date` draft that hasn't been saved yet, so it rides along in the same form and the same `useCardDetailForm` hook instead:

```ts
export type ReminderOption = "none" | "1_day" | "2_days" | "1_week" | "custom";

// useCardDetailForm gains, alongside its existing title/description/dueDate state:
const [reminderOption, setReminderOption] = useState<ReminderOption>("none");
const [customReminderDays, setCustomReminderDays] = useState("");
const [reminderError, setReminderError] = useState<string | undefined>(undefined);

// Seeded from `card` the same way title/description/dueDate are (effect in the existing block):
// card.reminder_lead_time_days === null -> "none"
// === 1 -> "1_day", === 2 -> "2_days", === 7 -> "1_week", any other integer -> "custom" + setCustomReminderDays(String(value))

function resolveReminderDays(): number | null {
  if (dueDate === "") return null;               // Requirement 25.8: no due date, no reminder
  if (reminderOption === "none") return null;
  if (reminderOption === "1_day") return 1;
  if (reminderOption === "2_days") return 2;
  if (reminderOption === "1_week") return 7;
  const n = Number(customReminderDays);
  return Number.isInteger(n) && n >= 1 && n <= 90 ? n : NaN; // NaN signals the Requirement 25.5 validation error
}
```

`handleSubmit` additionally validates `resolveReminderDays()` is not `NaN` (setting `reminderError` and aborting, like `titleError`/`descriptionError`, if it is) before calling `onSave({ ..., reminder_lead_time_days: resolveReminderDays() })` — `CardEditPatch` gains that one field, sent in the same `useBoardDnd.updateCard` call (and its existing optimistic-update/revert path, Property 1) that already carries `title`/`description`/`due_date`, rather than a second request. `CardDetailView` renders the Reminder `<select>` (None/1 day before/2 days before/1 week before/Custom…) plus, only when `reminderOption === "custom"`, the bounded numeric input, both `disabled` whenever `dueDate === ""` (Requirement 25.2) with the explanatory message shown alongside; clearing the Due Date field while editing immediately resets `reminderOption` to `"none"` in the same change handler that clears `dueDate`, so the control visibly disables itself before the User even submits (Requirement 25.8 — the backend's own cascade-clear is still the source of truth for the "no request without a due date" invariant, matching Property 10 below). For the `viewer` Role, `CardDetailView` renders the Card's current Reminder Lead Time as plain read-only text (reusing the same preset-label lookup the `<select>` uses) and never mounts the control (Requirement 25.9).

### User Profile Page (Requirement 26)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `app/profile/page.tsx` + `components/account/ProfileForm.tsx` + `useProfileForm` | `PATCH /api/users/me` | 26.1, 26.2, 26.3, 26.4, 26.5, 26.7 |
| `UserMenu` (extended with a new item) | none | 26.6 |

`/profile` is a top-level route, not nested under `app/boards/` — but it still renders the same header + Board Navigation Sidebar every `/boards/*` page does (Requirement 22, updated this round to cover `/profile`/`/my-tasks` too, per direct user feedback that losing the Sidebar while on these pages broke navigation continuity). Since Next.js's file-based layout nesting only reaches routes under `app/boards/`, the shared chrome previously living in `app/boards/layout.tsx` was extracted into `components/shared/AppShell.tsx`, which both `app/boards/layout.tsx` (now a thin wrapper) and `app/profile/page.tsx`/`app/my-tasks/page.tsx` (calling it directly, wrapping their own content as `children`) render identically. `AppShell` owns the Protected Route guard itself (`useAuthGuard()`, Requirement 3), rendering `LoadingState` in place of `children` until a Session is confirmed (26.7) — `ProfileForm` is its own component (next to `ChangePasswordForm` in `components/account/`) rather than inline page markup, matching this app's existing page/component split.

`useProfileForm` initializes local `name`/`email` state from `AuthContext`'s `user` on mount (26.1), client-side validates both against the same bounds as `RegisterSchema` (`name` 1-100 chars non-blank, `email` `Length(1, 254)` + a basic email-format check — Property 4), and on submit calls a new `useAuth.updateProfile({ name, email })`, which `PATCH`es `/api/users/me` and, on success, calls a new `AuthContext.updateUser(nextUser)` primitive (see below) and returns `nextUser` for the Toast (26.2). `CONFLICT` (duplicate email) is shown inline on the `email` field using the backend's own message — same inline-error pattern `ChangePasswordForm` already uses for `AUTHENTICATION_FAILED` (26.3); `VALIDATION_ERROR` inline per field via `getErrorFields` (26.4); anything else via `showErrorToast`. No password field is rendered anywhere on this page (26.5) — password changes stay exclusively on `ChangePasswordForm` (Requirement 19).

`UserMenu` gains one more `UserMenuItem` ("Edit Profile", navigating to `/profile`) above the existing "Reset Password" item — anticipated by that component's own design (Requirement 19's design section: "the one initial item... doesn't require the component itself to change when a future item is added") (26.6).

**`AuthContext.updateUser` (new primitive).** `AuthContextValue.login(user, token)` sets both `user` and `token` together and is not reusable here, since a profile update returns an updated User but no new token. A new `updateUser(nextUser: User): void` method sets `user` state and rewrites the persisted `localStorage` session with `nextUser` and the *existing* `token`, leaving the token and its expiry untouched — profile edits never need a new token.

### My Tasks Page (Requirement 27)

| Component/Hook | Backend call | Requirements |
|---|---|---|
| `app/my-tasks/page.tsx` + `components/my-tasks/MyTasksList.tsx` + `useMyTasks` | `GET /api/cards/mine` (`task-management-backend` Requirement 22) | 27.1, 27.2, 27.4, 27.5, 27.7 |
| `BoardSidebar` (extended with a new link) | none | 27.6 |

Like `/profile`, `/my-tasks` is a top-level route, not nested under `app/boards/`, rendered through the same shared `AppShell` (header + Board Navigation Sidebar, Requirement 22). `useMyTasks` fetches `GET /api/cards/mine` once on mount (no polling — this list changes only when a Card is (re)assigned, unlike Notifications) and exposes `{ groups, isLoading, error, refetch }` — matching `useBoardDashboard`'s existing shape rather than a one-off `{ cardsByBoard, status }` pair — grouping the flat response array by `board_id` client-side (the backend returns `board_id`/`board_name` per Card, R22.2, rather than a pre-grouped shape, so grouping is a plain loop here rather than a second request) while preserving the backend's own `due_date`-ascending order within each group (27.1). Because `MyTasksPage` calls `useMyTasks` directly (not gated by a layout the way `/boards/*` pages are, since `AppShell`'s own guard only wraps its `children` prop, not the page component calling it), the hook skips its fetch entirely while `token` is still `null` — covering both an unauthenticated visit (no request sent before the redirect) and the brief pre-hydration window — rather than sending a request `AuthContext` would reject anyway. `isLoading`/`error` drive the existing `LoadingState`/`ErrorState` shared components (27.2, Requirement 18.1-18.2) exactly like `useBoardDashboard` already does for `/`. `MyTasksList` renders one heading per Board (its name) followed by its Cards; each Card entry shows title, due date, and `StalenessBadge` (reusing the same component `CardItem` and `CardDetailView` already use, 27.4), and is a link to `/boards/<board_id>?card=<card_id>` — the identical query-param convention Search Result navigation already established (27.3, Requirement 23.4), so `app/boards/[boardId]/page.tsx` needs no change to support it. An empty `groups` renders a single "No tasks assigned to you yet." message instead of zero Board headings (27.5). `/my-tasks` is a Protected Route (Requirement 3) via the same `AppShell`/`useAuthGuard()` pattern `/profile` uses (27.7).

`BoardSidebar` (Requirement 22) gains one more persistent link, "My Tasks" (to `/my-tasks`), above its Board list — the same kind of fixed, always-visible entry point `UserMenu` grew for `/profile` (27.6).

## State Management

### `AuthContext`

```ts
interface AuthContextValue {
  user: { id: string; email: string; name: string } | null;
  token: string | null;
  isHydrating: boolean; // true until the localStorage check below completes
  login: (user, token: string) => void;
  logout: () => void;
}
```

### Session persistence and token expiry

Since the backend now issues a standard JWT (`task-management-backend` V4), its `exp` claim is read directly instead of the frontend computing and storing its own expiry estimate. The token's payload segment (the middle, base64url-encoded part between the two `.` separators) is decoded client-side with no signature verification — this is purely a local, best-effort "is this obviously expired" check for UX (e.g. skipping a doomed-to-401 request, or deciding whether to show the login page before the first API call returns); the backend remains the sole source of truth for whether a token is actually valid, enforced via the 401 interception below regardless of what the decoded `exp` says:

```ts
interface StoredSession {
  token: string;
  user: { id: string; email: string; name: string };
}

function decodeExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return typeof payload.exp === "number" ? payload.exp * 1000 : null; // exp is seconds since epoch
  } catch {
    return null; // malformed token: treat as unusable, not as "never expires"
  }
}
```

On mount, `AuthProvider` reads `localStorage["revotask_session"]`; if present and `decodeExpiry(token)` is a future timestamp, it hydrates `user`/`token` from storage (Requirement 2.4). If the stored value is absent, unparsable, or `decodeExpiry(token)` is `null` or in the past, it clears the key and leaves the User unauthenticated (Requirement 2.5). `isHydrating` is `true` for the one tick this check takes, so `AuthGuard` can avoid flashing a login redirect before hydration finishes.

`AuthProvider` also registers itself as `apiClient`'s 401 handler on mount:

```ts
useEffect(() => {
  registerUnauthorizedHandler(() => {
    logout();
    router.push("/login");
  });
}, []);
```

`registerUnauthorizedHandler` is a tiny module-level setter in `utils/apiClient.ts`; `apiRequest` calls the registered handler whenever a response's `error.code === "AUTHENTICATION_REQUIRED"`, satisfying Requirement 2.6 from one place regardless of which hook triggered the request.

### `BoardContext` and `useBoardDnd` — Optimistic Updates (Requirement 8, 9, 10, 11, per `frontend.md` State Management #2, #4)

`BoardProvider` holds the current Board's Columns (each with nested Cards), `myRole`, and exposes mutation functions that all follow the same optimistic pattern described in `frontend.md`:

```ts
function moveCard(cardId: string, toColumnId: string, toPosition: number) {
  const previous = columns;
  setColumns((prev) => optimisticallyMoveCard(prev, cardId, toColumnId, toPosition));

  const card = findCard(previous, cardId);
  apiRequest(`/api/boards/${boardId}/cards/${cardId}/move`, {
    method: "PATCH",
    token,
    body: { target_column_id: toColumnId, target_position: toPosition, version: card.version },
  })
    .then((updatedCard) => setColumns((prev) => applyConfirmedCard(prev, updatedCard)))
    .catch((err: ApiError) => {
      setColumns(previous); // revert (Requirement 10.3)
      showToast("error", getErrorMessage(err));
      if (err.code === "STALE_POSITION") refetchBoard();
    });
}
```

`reorderColumn`, `createCard`, `updateCard`, `deleteCard`, `createColumn`, `renameColumn`, `deleteColumn`, `assignLabel`, `removeLabel` all follow this same revert-on-`catch` shape, differing only in the optimistic state transform and the endpoint called — satisfying the corresponding "revert any Optimistic Update already applied" criterion in Requirements 7.6, 8.3, 9.7, 10.3, 11.5, 12.6 from one consistent implementation pattern rather than one-off logic per mutation.

### `ToastContext`

A simple queue (`{ id, type: "success" | "error", message }[]`) with `show(type, message)` and auto-dismiss after a fixed duration; `BaseToast` renders the queue. Used wherever the "Error Handling & Toast Mapping" table below specifies a Toast.

### `NotificationContext`

Holds the polling-derived `unreadCount` and the Notification Panel's open/closed state, per the "Notifications (Requirement 21)" section above. Scoped to `app/boards/layout.tsx` (every `/boards/*` page), not to `AuthContext` or `BoardContext`: it needs the Session's token (to poll) but is not specific to any one Board, and unlike `BoardContext` it must keep running (and stop) based on Session lifecycle alone, independent of which Board page the User is currently on.

## Drag-and-Drop Design (Requirement 11)

`BoardView` owns a single `DndContext`:

```tsx
<DndContext
  sensors={useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )}
  autoScroll // satisfies Requirement 11.7
  onDragStart={handleDragStart}
  onDragOver={handleDragOver}   // updates the Drop Placeholder as the item moves across Columns (11.3, 11.4)
  onDragEnd={handleDragEnd}     // commits via useBoardDnd.reorderColumn / moveCard (11.5)
  onDragCancel={handleDragCancel}
>
  <SortableContext items={columnIds} strategy={horizontalListSortingStrategy}>
    {columns.map((column) => (
      <BoardColumn key={column.id} column={column}>
        <SortableContext items={column.cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {column.cards.map((card) => <CardItem key={card.id} card={card} />)}
        </SortableContext>
      </BoardColumn>
    ))}
  </SortableContext>
  <DragOverlay>{activeItem ? <DragPreview item={activeItem} /> : null}</DragOverlay>
</DndContext>
```

Mapping from Requirement 11's acceptance criteria to this implementation:

| Criterion | Implementation |
|---|---|
| 11.1 (scope: Columns and Cards only) | Only `BoardColumn` and `CardItem` register `useSortable`; `BoardList`, `MemberPanel` rows, `CardLabelPicker` chips, `CardCommentThread` entries, and `CardAttachmentList` entries never do |
| 11.2 (mouse + touch parity) | `PointerSensor` (mouse) and `TouchSensor` (touch, with a short press-delay so a tap-to-scroll gesture isn't mistaken for a drag) feed the same `onDragEnd` |
| 11.3 (drag preview + Drop Placeholder) | `DragOverlay` renders the preview; `useSortable`'s own transform/transition on the sibling items renders the insertion gap |
| 11.4 (cross-Column Card drop) | Each Column is its own `SortableContext`; `onDragOver` detects when `active`'s container differs from `over`'s and moves the dragged Card into the hovered Column's list in local state before drop, which is the standard dnd-kit multi-container pattern. Because that local state already holds the dragged Card inside its current drop target by the time `onDragEnd` resolves the final target index, `resolveCardDropTarget` computes the index against that Column's Cards *excluding* the dragged Card itself (the same "siblings" set `card_service.move_card` validates `target_position` against) — never against the raw `cards.length`/`findIndex` result, which double-counts the dragged Card and sends a `target_position` one past the backend's valid range (bugfix, 2026-11-18, see CHANGELOG V4) |
| 11.5 (cancel on invalid drop or Escape) | `onDragCancel` resets to the pre-drag `columns` snapshot and sends no request; a `keydown` listener for `Escape` registered only while `activeItem` is set calls dnd-kit's `cancelDrop` |
| 11.6 (keyboard alternative) | `KeyboardSensor` with `sortableKeyboardCoordinates` — Tab to focus a Column/Card handle, Space to lift, Arrow keys to move, Space to drop — produces the same `onDragEnd` payload as a mouse drag, so no separate up/down button UI is needed |
| 11.7 (auto-scroll) | `autoScroll` prop on `DndContext` (dnd-kit default behavior, left enabled) |
| 11.8 (single-item only) | Each `CardItem`/`BoardColumn` is individually sortable; no multi-select state is introduced anywhere in `BoardContext` |
| 11.9 (OS file drag excluded) | Attachment upload (`CardAttachmentList`) uses a plain `<input type="file">` plus `BaseButton`, never an `onDrop` handler on the window/document |

Each Column and Card's drag handle carries an `aria-label` describing the item (e.g. `"Card: Design review checklist, press space to pick up"`), and `DndContext`'s `announcements` prop is set to dnd-kit's default English announcements, giving screen readers drag-start/over/end feedback for free alongside the keyboard path.

## Error Handling & Toast Mapping (Requirement 18)

| Backend `error.code` | HTTP | UI treatment |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Inline field errors from `error.fields`, next to the relevant form field (Requirements 1.4, 4.6, 6.3, 7.5, 9.6, 11.4, 12.4, 26.4 as applicable); for the Reminder control (Requirement 25.5), client-side validation (`resolveReminderDays()` returning `NaN`) already prevents every case the backend's own R19.2/19.3 validation would reject, so this code is not expected to be reachable from that control in practice |
| `AUTHENTICATION_FAILED` | 401 | On the login form: single inline message "Incorrect email or password." (Requirement 2.2) — never field-specific. On `ChangePasswordForm` (Requirement 19.5): the backend's own `message` ("Current password is incorrect.") shown inline on the current-password field instead — this call site's only possible cause for the code, so the specific message is used rather than the login form's generic one |
| `AUTHENTICATION_REQUIRED` | 401 | Global: clear Session, navigate to `/login` (Requirement 2.6, 3) — no Toast, since the User is about to leave the page |
| `FORBIDDEN` | 403 | Toast: "You don't have permission to do that." (Requirement 16.3) — reachable only if the frontend's own Role check (Requirement 16.1) missed a case |
| `*_NOT_FOUND` (`BOARD_NOT_FOUND`, `COLUMN_NOT_FOUND`, `CARD_NOT_FOUND`, `LABEL_NOT_FOUND`, `COMMENT_NOT_FOUND`, `ATTACHMENT_NOT_FOUND`, `MEMBERSHIP_NOT_FOUND`, `USER_NOT_FOUND`, `LABEL_ASSIGNMENT_NOT_FOUND`) | 404 | Toast with the resource-specific message (Requirement 18.4); if the missing resource is the current page's own subject (e.g. the open Board was deleted by another member), also navigate away instead of rendering a broken page |
| `CONFLICT` (`EMAIL_ALREADY_REGISTERED`, `MEMBERSHIP_ALREADY_EXISTS`, `SOLE_OWNER_CONFLICT`) | 409 | `EMAIL_ALREADY_REGISTERED`/`MEMBERSHIP_ALREADY_EXISTS`: inline error on the relevant form (Requirements 1.3, 6.3, 26.3); `SOLE_OWNER_CONFLICT`: Toast, member list left unchanged (Requirement 6.6) |
| `STALE_POSITION` | 409 | Revert the Optimistic Update, Toast: "This item was moved by someone else — refreshing." then re-fetch the Board (Requirements 8.3, 10.3) |
| `CROSS_BOARD_REFERENCE` | 400 | Toast (this case is prevented client-side by only ever offering same-Board targets, so it signals a stale client state) |
| `INVALID_ASSIGNEE` | 400 | Revert the Optimistic Update on `AssigneePicker`, Toast describing the failure (Requirement 20.3) — reachable only if the member list shown was stale (e.g. the target was just removed from the Board) |
| `NOTIFICATION_NOT_FOUND` | 404 | Toast: "This notification is no longer available." and remove it from the rendered Notification Panel list (Requirement 21.9) |
| anything else / network failure (background unread-count poll) | n/a | No Toast; leave the last polled count, retry next interval (Requirement 21.8) |
| anything else / network failure (all other requests) | n/a | Generic Toast: "Something went wrong. Please try again." |

`utils/errorMessages.ts` implements this table as `getErrorMessage(err: ApiError): string` plus `getErrorFields(err: ApiError)`, so every call site uses the same mapping (Requirement 18.4).

## Responsive Layout (Requirement 17)

Tailwind's default `md:` breakpoint (768px) is the single tablet threshold used throughout, per `frontend.md` Styling Standards #4:

- `BoardView`: `flex flex-col md:flex-row md:overflow-x-auto` (Requirements 17.1, 17.2)
- `BaseModal`: accepts the Card Detail View's content and renders `fixed inset-0` (full-screen) below `md:`, and a centered, max-width panel at `md:` and above — one component, two breakpoint-driven states, per `frontend.md` Styling Standards #5/#6 rather than two separate modal implementations (Requirement 17.3)
- `BoardSidebar`: collapsed by default below `md:`, open by default at/above `md:`, using the same `768px` threshold (Requirement 22.8); manually minimizable/restorable at any size via its own header control and floating toggle button (Requirement 22.9)
- `BoardFilterBar`: a single popover trigger button at every viewport size (no inline checkbox groups in the Board header itself), so its three categories' content never needs their own responsive layout — only the popover panel's own max-height/scroll, same as `SearchResultsPanel`'s (Requirement 24.1)

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system.* Most of this spec's acceptance criteria describe rendering and request-triggering behavior tied to a specific user gesture, which is better suited to interaction/integration tests than property-based tests. The subset below is pure, input-driven logic with no DOM or network dependency, which is where property-based testing adds the most value for this feature.

### Property 1: Optimistic rollback restores exact prior state

For any Board state and any mutating action (column reorder, card move, card/column CRUD, label assign/remove) whose request fails, or whose drag gesture is cancelled before any request is sent, the Board state after the `catch`/cancel handler runs is deep-equal to the Board state immediately before the optimistic update was applied — never a partial merge of the optimistic and prior states.

**Validates: Requirements 7.6, 8.3, 9.7, 10.3, 11.5, 12.6**

### Property 2: Role-to-control visibility matrix

For any Role (`owner`/`member`/`viewer`) and any mutating control covered by Requirements 5-14, `permissions.ts`'s predicate for that control returns `true` if and only if the Requirement's stated Role list includes that Role — and every component gating a control calls the shared predicate rather than re-implementing the Role check inline.

**Validates: Requirements 5.2, 6.7, 7.4, 8.4, 9.5, 10.5, 12.5, 16.1**

### Property 3: Staleness rendering is a pure function of backend-supplied values

For any `(is_stale, days_in_column)` pair returned by the backend, the rendered badge visibility and elapsed-time label depend only on that pair (and the formatting locale) — never on a client-computed elapsed time derived from `column_entered_at`, which this spec does not even receive.

**Validates: Requirements 15.1, 15.2, 15.3**

### Property 4: Client-side validation agrees with the backend schema bounds

For every form field with a client-side validator (registration name/email/password; login email; Board/Column/Card/Label/Comment name/title/body length bounds; Attachment size/filename length; profile name/email), an input accepted by the client validator is also accepted by the corresponding backend Marshmallow field constraint, and an input rejected by the client validator is also rejected server-side — so the two bound sets are identical, not merely overlapping.

**Validates: Requirements 1.2, 4.6, 7.5, 9.6, 12.4, 13.5, 14.3, 26.2**

### Property 5: Polling timer lifecycle

For any sequence of `token` transitions passed to `useNotificationPolling` (none → a token, a token → a different token, a token → `null`), at most one `setInterval` timer is pending at any instant, and every transition's cleanup calls `clearInterval` on the previously pending timer (if any) before a new one, if any, is started.

**Validates: Requirements 21.1, 21.2**

### Property 6: Unread count reflects only successful polls

For any sequence of polls where some succeed and some fail, the displayed `unreadCount` after the sequence equals the value returned by the most recent *successful* poll — a failed poll never changes it.

**Validates: Requirements 21.8**

### Property 7: Shared Board list consistency

For any sequence of Board create/rename/delete actions, the set and names of Boards rendered by every `BoardSummaryContext` consumer (Board Dashboard, Board Navigation Sidebar) at any point after the sequence are identical — never a state where one consumer reflects a Board the other doesn't yet, or still does after a delete.

**Validates: Requirements 22.7**

### Property 8: Search debounce fires at most once per interval

For any sequence of `query` changes arriving faster than `debounceMs` apart, `useGlobalSearch` sends at most one request per `debounceMs` window, and that request's query parameter equals the last value `query` held when the window elapsed — never an intermediate keystroke's value.

**Validates: Requirements 23.9**

### Property 9: Filter predicate is exactly AND-across-categories, OR-within-category

For any Board's Cards and any `BoardFilterSelection`, `isCardVisible(card)` returns `true` if and only if, for every one of the three categories (Member, Due Date, Label) that has at least one selected option, `card` matches at least one of that category's selected options — and a category with zero selected options never excludes any Card. `isCardVisible` never reads or depends on anything outside its `card`/`selection`/`currentUserId` arguments (in particular, never on `BoardContext`'s `setColumns`), so evaluating it any number of times never mutates Board state.

**Validates: Requirements 24.2, 24.3, 24.4, 24.5**

### Property 10: Reminder Lead Time is never shown or sent without a due date

For any sequence of edits applied to `useCardDetailForm`'s `dueDate`/`reminderOption`/`customReminderDays` state (in any order, including setting a Reminder before a due date is ever entered), `resolveReminderDays()` returns `null` whenever `dueDate === ""` at that point, and the Reminder control's rendered `disabled` state is `true` under exactly the same condition — so the UI can never submit a non-null `reminder_lead_time_days` alongside a null `due_date`, matching the backend's own Property 39.

**Validates: Requirements 25.2, 25.8**

## Testing Strategy

| Layer | Tool | Scope |
|---|---|---|
| Pure logic (Properties 1-4, 9-10) | Jest + `fast-check` | `utils/permissions.ts`, `utils/dateUtils.ts`, optimistic-update reducers in `useBoardDnd`, client-side validators, `useBoardFilters.isCardVisible`, `useCardDetailForm.resolveReminderDays` |
| Timer/debounce lifecycle (Properties 5-6, 8) | Jest fake timers (`jest.useFakeTimers()`) | `useNotificationPolling`: asserts `setInterval`/`clearInterval` call counts and ordering across mount, token changes, and unmount; asserts `unreadCount` is unchanged after a mocked rejected poll. `useGlobalSearch`: asserts a burst of `setQuery` calls within one `debounceMs` window yields exactly one `apiRequest` call, with the last queued value |
| Shared context consistency (Property 7) | Jest + React Testing Library | `BoardSummaryContext`: create/rename/delete via one consumer's handler is reflected in another consumer subscribed to the same Provider, without a re-fetch |
| Components | Jest + React Testing Library | Form validation/submission states, Role-based conditional rendering, loading/error/empty states (Requirement 18) |
| Drag-and-drop interaction | React Testing Library + `@dnd-kit` test utilities, simulating pointer and keyboard sequences | Requirement 11's mouse, touch-equivalent, and keyboard reorder/move paths, plus cancel-on-Escape |
| End-to-end | Playwright | Full flows: register → login → create Board → add Column/Card → drag reorder → log out; session-restore-on-reload; 401-triggers-logout; open Notification Panel → mark read → badge decrements; logout while the polling timer is active leaves no further poll requests observed |

This mirrors `task-management-backend`'s testing strategy in spirit (property-based tests for pure, universally-quantified logic; integration-style tests for everything that depends on sequencing or external state) without duplicating backend test scope — the frontend's tests assume the backend API behaves per its own spec and mock it at the `apiClient` boundary.
