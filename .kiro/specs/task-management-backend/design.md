# Design Document: Task Management Backend

## Overview

This document describes the technical design of the backend API for a Trello-like task management application, implementing Requirements 1-13. The backend is a Flask application using SQLAlchemy for persistence and Marshmallow for request validation and response serialization, organized as one Blueprint per feature area with business logic isolated in a service layer. All design decisions below follow the approved `backend.md` and `data-model.md` steering documents; no alternative architecture was considered, since those documents are binding.

The system's central domain hierarchy is `Board -> Column -> Card`, with `BoardMembership` controlling access to a `Board` and its descendants, and `Label`, `Comment`, and `Attachment` as satellite resources on a `Card`. Requirement 13 (card staleness) extends the `Card` resource with a `column_entered_at` timestamp and two fields (`is_stale`, `days_in_column`) computed at read time rather than stored.

## Architecture

### Layered request flow

Every request flows through the same four layers: routing/auth, schema validation, service (business logic + authorization + persistence), and response serialization. No layer skips ahead — a route never queries the database directly, and a service never builds an HTTP response.

```mermaid
flowchart LR
    Client -->|HTTP request| Route["Route Handler\n(<=5 lines, @token_required)"]
    Route -->|raw JSON/path/query params| Schema["Marshmallow Input Schema\n.load()"]
    Schema -->|validated dict| Service["Service Layer\n(authorization, domain rules,\ntransactions)"]
    Service -->|ORM reads/writes| DB[(PostgreSQL)]
    Service -->|domain object / raises typed exception| Route
    Route -->|.dump()| OutSchema["Marshmallow Output Schema"]
    OutSchema -->|"{data: ...} or {error: ...}"| Client
    Service -.->|raises| ErrorHandler["Global Error Handler"]
    ErrorHandler -->|"{error: {code, message, fields?}}"| Client
```

### Blueprint structure

Following `backend.md` Section 1, each feature is an independent Blueprint under `app/blueprints/<feature>/`:

```text
app/
  blueprints/
    auth/           # Requirements 1, 2 — registration, login, token issuance (Auth_Service)
      routes.py     # auth_bp (/api/auth)
      service.py
      schema.py
    users/          # Requirements 15, 21 — password change, profile (Auth_Service)
      routes.py     # users_bp (/api/users) + profile_bp (/api/users)
      service.py
      schema.py
    boards/         # Requirement 3 (Board_Service)
      routes.py
      service.py
      schema.py
    memberships/     # Requirement 4 (Membership_Service)
      routes.py
      service.py
      schema.py
    columns/         # Requirements 5, 6 (Column_Service)
      routes.py
      service.py
      schema.py
    cards/           # Requirements 7, 8, 13, 16, 19, 22 (Card_Service)
      routes.py      # cards_bp (/api/boards) + my_cards_bp (/api/cards)
      service.py
      schema.py
    labels/          # Requirement 9 (Label_Service)
      routes.py
      service.py
      schema.py
    comments/        # Requirement 10 (Comment_Service)
      routes.py
      service.py
      schema.py
    attachments/     # Requirement 11 (Attachment_Service)
      routes.py
      service.py
      schema.py
    notifications/   # Requirement 17 (Notification_Service)
      routes.py
      service.py
      schema.py
    search/          # Requirement 18 (Search_Service)
      routes.py
      service.py
      schema.py
    analytics/       # Requirement 20 (Analytics_Service)
      routes.py
      service.py
      schema.py
  jobs/
    notification_scan.py  # Requirement 17.4, 17.5 — `flask scan-notifications` CLI command
  models/            # Shared SQLAlchemy models (one module per table)
  authorization.py   # Shared board-derivation + role-hierarchy helper (Requirement 12)
  exceptions.py      # Typed exception hierarchy
  error_handlers.py  # Global Flask error handler registering exceptions.py -> envelope
  extensions.py      # db, token auth decorator, etc.
```

`memberships` depends on `boards` (to look up a Board) and `users` (to look up an invited User by email); `cards` depends on `columns` and `boards`; `labels`, `comments`, and `attachments` depend on `cards`. Per `backend.md`, a lower-level blueprint (e.g. `boards`) never imports from a higher-level one (e.g. `cards`), avoiding circular dependencies. `search` and `analytics` sit above every other blueprint and have no descendants of their own: each reads (and, for `analytics`'s Done_Column designation, writes) directly against the shared SQLAlchemy models in `app/models/` rather than importing `columns`'/`cards`'/`comments`' own `service.py` modules, which keeps the same acyclic dependency shape intact.

### Cross-Origin Resource Sharing (CORS)

`task-management-frontend`'s browser client calls this API from a different origin in every environment (local dev: frontend on one port, backend on another; any deployed environment: separate frontend/backend hosts), so the app factory (`app/__init__.py`) initializes `flask_cors.CORS(app, origins=app.config["CORS_ORIGINS"], supports_credentials=True)` on every request, right after `db`/`migrate` are initialized. `CORS_ORIGINS` (`app/config.py`) is a comma-separated allowlist read from the `CORS_ORIGINS` environment variable — `DevelopmentConfig` defaults it to `http://localhost:3000` when unset, `Config`'s base default is empty (no origin allowed) so a production deployment must set it explicitly rather than inherit a permissive default. No Requirement describes this: it is transport-level plumbing the frontend's own fetch calls need to function cross-origin, not a change to any endpoint's business behavior (see CHANGELOG V5).

### Entity-relationship overview

```mermaid
erDiagram
    USERS ||--o{ BOARD_MEMBERSHIPS : "has"
    BOARDS ||--o{ BOARD_MEMBERSHIPS : "has"
    BOARDS ||--o{ COLUMNS : "contains"
    BOARDS ||--o{ LABELS : "defines"
    COLUMNS ||--o{ CARDS : "contains"
    CARDS ||--o{ CARD_LABELS : "tagged with"
    LABELS ||--o{ CARD_LABELS : "applied to"
    CARDS ||--o{ COMMENTS : "has"
    CARDS ||--o{ ATTACHMENTS : "has"
    USERS ||--o{ COMMENTS : "authors"
    USERS ||--o{ ATTACHMENTS : "uploads"
```

## Components and Interfaces

### Shared authorization helper (`app/authorization.py`)

Requirement 12 requires that every Column/Card/Label/Comment/Attachment operation derive its owning Board the same way and check membership against that derived Board, never a client-supplied id. This is implemented once and called from every service, rather than re-implemented per blueprint:

```python
def derive_board_id(resource) -> UUID:
    """Follows the documented parent-child chain to the owning board id.
    Column/Label -> board_id directly.
    Card -> column.board_id.
    Comment/Attachment -> card.column.board_id.
    """

def require_role(user, board_id, minimum_role) -> BoardMembership:
    """Loads the user's BoardMembership for board_id.
    Raises NotBoardMemberException if none exists.
    Raises InsufficientRoleException if membership.role is below minimum_role
    in the hierarchy owner > member > viewer.
    Returns the membership otherwise (so callers can reuse role/user_id).
    """
```

Every mutating service method loads the target resource first (raising a not-found exception if it, or its stated parent/board in the path, doesn't match — Requirement 12.2), then calls `require_role` with the operation's minimum role, and only then executes the mutation. This ordering — not-found before authorization — is Requirement 12.2's explicit rule and is enforced by always resolving the resource row before calling `require_role`.

### `auth` blueprint — Auth_Service (Requirements 1, 2)

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/register` | public | Create a User (R1) |
| POST | `/api/auth/login` | public | Issue a token (R2) |

Service responsibilities: hash passwords (never persist or return plaintext), enforce case-insensitive email uniqueness, issue and validate a JWT with a 24-hour expiry, and return a uniform authentication error for both "unknown email" and "wrong password" (R2.4). `register_user`/`login_user` live in `app/blueprints/auth/service.py`; `RegisterSchema`/`LoginSchema` in `app/blueprints/auth/schema.py`. Both routes dump their response with `UserResponseSchema`, imported from `app.blueprints.users.schema` — the canonical User-representation schema stays defined once, alongside `get_profile`/`update_profile` which also dump with it, rather than duplicated per blueprint; this is the same cross-blueprint schema-import shape `cards/schema.py` already uses for `boards/schema.py`'s `CardSummarySchema`.

**Authentication token format.** Per `backend.md` Section 4, the token returned by `POST /api/auth/login` is a JWT (RFC 7519), signed with HS256 using the app's `SECRET_KEY`. Its payload carries the registered `sub` claim (the authenticated User's id, as a string) and the registered `iat`/`exp` claims, with `exp` set to 24 hours (`TOKEN_MAX_AGE_SECONDS = 86400`) after `iat` (R2.2). `app/extensions.py`'s `generate_token`/`verify_token` wrap `jwt.encode`/`jwt.decode`; `verify_token` lets PyJWT's own `exp` check reject an expired token inside `decode()`, catching `jwt.PyJWTError` (the base class covering an invalid signature, malformed token, or expired `exp`) and raising `AuthenticationRequiredException` uniformly for all three cases (R2.6). The token is opaque to the route layer beyond its `sub` claim: `token_required` decodes it, loads the matching `User` by id, and rejects the request if no such `User` exists, before `g.current_user` is set.

### `users` blueprint — Auth_Service (Requirements 15, 21)

| Method | Path | Auth | Description |
|---|---|---|---|
| PATCH | `/api/users/password` | token | Change the authenticated User's password (R15) |
| GET | `/api/users/me` | token | Return the authenticated User's own profile (R21.1) |
| PATCH | `/api/users/me` | token | Update the authenticated User's name and email (R21.2) |

`change_password` verifies `current_password` against the authenticated User's stored hash (raising `IncorrectPasswordException` — same `AUTHENTICATION_FAILED` code as a failed login, distinct message — on mismatch, R15.2) before hashing and persisting `new_password` (R15.1, R15.5); `g.current_user` (set by `@token_required`) identifies which User's password changes, so the request body carries no user id.

**Profile (R21).** `get_profile(user)` is a pass-through (`g.current_user` already is the full `User` row; the route dumps it with the existing `UserResponseSchema`, R21.1). `update_profile(user, data)` applies `data["name"]` and `data["email"]` directly — both required, a full-replace update, the same convention Board rename (R3.5) and Label rename (R9.11) already use rather than a partial patch — re-checking case-insensitive email uniqueness against every other User before committing (`User.email != user.email` guard plus the query, so re-submitting the User's own current email is never a conflict), and raising `EmailAlreadyRegisteredException` on a match (R21.3); it never reads or writes `password_hash` (R21.5).

`PATCH /api/users/password` (`users_bp`) and `GET`/`PATCH /api/users/me` (a second `Blueprint` object, `profile_bp`) are both defined in `app/blueprints/users/routes.py` and both registered at `url_prefix="/api/users"` — one feature directory, two `Blueprint` objects sharing one prefix, kept separate per the existing `profile_bp`/`users_bp` split rather than merged into one `Blueprint`. `change_password`/`get_profile`/`update_profile` all live in the same `service.py`, since all three operate on the same `User` model and `Auth_Service` concept (R15, R21) — distinct from `register_user`/`login_user`, which moved to `app/blueprints/auth/` since registration/login is a separate concern (issuing a token/identity) from managing an already-authenticated User's own account. This app's existing convention already shows blueprint-to-URL-prefix mapping is many-to-one, not 1:1 (`notifications_bp`/`search_bp` share `/api`; `boards_bp`, `memberships_bp`, `columns_bp`, `cards_bp`, `labels_bp`, `comments_bp`, `attachments_bp`, and `analytics_bp` all share `/api/boards` despite being seven separate blueprint modules), so two `Blueprint` objects inside one feature directory sharing `/api/users` is the same pattern applied in the other direction.

Per requirements.md's own Introduction ("implementation details ... are defined separately") and Glossary, `Auth_Service` is a single logical domain component spanning Requirements 1, 2, 15, and 21; splitting its implementation across two blueprint directories (`auth/` for R1/R2, `users/` for R15/R21) is a file-structure decision per `backend.md` §1 and doesn't change which domain service requirements.md attributes these behaviors to.

### `boards` blueprint — Board_Service (Requirement 3)

| Method | Path | Min. Role | Description |
|---|---|---|---|
| POST | `/api/boards` | authenticated | Create Board; creates owner membership (R3.1) |
| GET | `/api/boards` | authenticated | List Boards the User has membership on (R3.2) |
| GET | `/api/boards/<board_id>` | viewer | Board detail with Columns/Cards ordered by position (R3.3); each nested Column includes its `version`, each nested Card includes its `version`/`is_stale`/`days_in_column`/`label_ids`/`comment_count` (`board-detail-nested-fields` bugfix) plus `due_date`/`assignee_id` (R3.10, this round) |
| PATCH | `/api/boards/<board_id>` | owner | Rename Board (R3.5) |
| DELETE | `/api/boards/<board_id>` | owner | Delete Board and all descendants (R3.7) |

### `memberships` blueprint — Membership_Service (Requirement 4)

| Method | Path | Min. Role | Description |
|---|---|---|---|
| POST | `/api/boards/<board_id>/members` | owner | Invite a registered User by email (R4.1) |
| GET | `/api/boards/<board_id>/members` | viewer | List members (R4.10) |
| PATCH | `/api/boards/<board_id>/members/<user_id>` | owner | Change a member's role (R4.6) |
| DELETE | `/api/boards/<board_id>/members/<user_id>` | owner | Remove a member (R4.8) |

Service responsibilities additionally enforce the sole-owner invariant (R4.9): before a role-change or removal, the service counts remaining `owner` memberships on the Board excluding the target row; if the result would be zero, it raises a conflict exception instead of mutating.

### `columns` blueprint — Column_Service (Requirements 5, 6)

| Method | Path | Min. Role | Description |
|---|---|---|---|
| POST | `/api/boards/<board_id>/columns` | member | Create Column, appended to end (R5.1) |
| PATCH | `/api/boards/<board_id>/columns/<column_id>` | member | Rename Column (R5.2) |
| DELETE | `/api/boards/<board_id>/columns/<column_id>` | member | Delete Column and descendants (R5.3) |
| PATCH | `/api/boards/<board_id>/columns/<column_id>/position` | member | Reorder Column to a target position (R6.1) |

### `cards` blueprint — Card_Service (Requirements 7, 8, 13)

| Method | Path | Min. Role | Description |
|---|---|---|---|
| POST | `/api/boards/<board_id>/columns/<column_id>/cards` | member | Create Card, appended to end (R7.1) |
| GET | `/api/boards/<board_id>/columns/<column_id>/cards/<card_id>` | viewer | Card detail incl. `label_ids`, `comment_count`, `is_stale`, `days_in_column` (R7.4, R13.5) |
| PATCH | `/api/boards/<board_id>/columns/<column_id>/cards/<card_id>` | member | Update title/description/due_date/assignee_id/reminder_lead_time_days (R7.3, R16.1, R16.2, R19.1, R19.4, R19.5) |
| DELETE | `/api/boards/<board_id>/columns/<column_id>/cards/<card_id>` | member | Delete Card and descendants (R7.5) |
| PATCH | `/api/boards/<board_id>/cards/<card_id>/move` | member | Move Card to a target column + position (R8.1) |

`reminder_lead_time_days` (R19) is implemented the same way Card Assignment (R16) was: an additional optional field on the existing `UpdateCardSchema`/`card_service.update_card`, not a new blueprint or endpoint. `card_service.update_card` applies two cross-field rules in this order, inside the same transaction as every other field update:

1. If the resulting `due_date` (after applying this request) is `None`, force `reminder_lead_time_days` to `None` regardless of what the request sent for it (R19.4) — checked first so a request that clears `due_date` and sets a lead time in the same call still ends up with no lead time.
2. Otherwise, if the request includes a non-null `reminder_lead_time_days`, validate it is an integer from 1 to 90 (`UpdateCardSchema`, R19.3) and that the Card's resulting `due_date` is non-null (R19.2) — raising `ValidationError` before any write if either check fails.

`CardResponseSchema`/`CardSummarySchema` both gain a dump-only `reminder_lead_time_days` field (R19.6), serialized the same way `assignee_id` already is.

### `labels` blueprint — Label_Service (Requirement 9)

| Method | Path | Min. Role | Description |
|---|---|---|---|
| POST | `/api/boards/<board_id>/labels` | member | Create Label (R9.1) |
| GET | `/api/boards/<board_id>/labels` | viewer | List the Board's Labels (R9.10) |
| PATCH | `/api/boards/<board_id>/labels/<label_id>` | member | Rename/recolor Label (R9.11) |
| DELETE | `/api/boards/<board_id>/labels/<label_id>` | member | Delete Label and its Card associations (R9.3) |
| POST | `/api/boards/<board_id>/cards/<card_id>/labels` | member | Assign Label to Card, idempotent (R9.4) |
| DELETE | `/api/boards/<board_id>/cards/<card_id>/labels/<label_id>` | member | Remove association (R9.6) |

`list_labels` and `update_label` were added alongside the frontend's card-level Label picker (which needs every Board Label on open, not only ones created client-side this session — see `task-management-frontend` CHANGELOG for the matching round) and its pencil-to-edit control. `update_label` takes the same `name`/`color` shape as `create_label` (`UpdateLabelSchema` reuses `CreateLabelSchema`'s validators), applied as a full replace rather than a partial patch — the edit form always submits both fields together, so there is no "update only `color`" case to support.

### `comments` blueprint — Comment_Service (Requirement 10)

| Method | Path | Min. Role | Description |
|---|---|---|---|
| POST | `/api/boards/<board_id>/cards/<card_id>/comments` | member | Add Comment (R10.1) |
| GET | `/api/boards/<board_id>/cards/<card_id>/comments` | viewer | List Comments ascending by `created_at` (R10.2) |
| PATCH | `/api/boards/<board_id>/cards/<card_id>/comments/<comment_id>` | author only | Edit Comment body, refreshes `updated_at` (R10.8, R10.9) |
| DELETE | `/api/boards/<board_id>/cards/<card_id>/comments/<comment_id>` | author or owner | Delete Comment (R10.3, R10.4) |

### `attachments` blueprint — Attachment_Service (Requirement 11)

| Method | Path | Min. Role | Description |
|---|---|---|---|
| POST | `/api/boards/<board_id>/cards/<card_id>/attachments` | member | Add Attachment, max 10MB (R11.1) |
| GET | `/api/boards/<board_id>/cards/<card_id>/attachments` | viewer | List Attachments by upload time (R11.2) |
| DELETE | `/api/boards/<board_id>/cards/<card_id>/attachments/<attachment_id>` | member | Delete Attachment (R11.3) |

### Card Assignment (Requirement 16)

Card Assignment is implemented as an additional field on the existing `cards` blueprint rather than a new blueprint: `UpdateCardSchema` gains an optional `assignee_id` (nullable UUID), and `card_service.update_card` — already the single place that mutates a Card's writable fields — validates it the same way `label_service.assign_label` validates a Label's Board before applying it:

```python
if "assignee_id" in data:
    if data["assignee_id"] is not None:
        require_board_membership(data["assignee_id"], board_id)  # raises InvalidAssigneeException
    card.assignee_id = data["assignee_id"]
```

`require_board_membership` is a small new helper in `app/authorization.py` alongside `require_role`, checking that the *target* user (not the requester) holds any `BoardMembership` row on the derived Board (R16.4). Assignment itself still requires the *requester* to be `owner`/`member` via the existing `require_role(current_user, board_id, "member")` call already made for every Card update (R16.5). `CardResponseSchema`/`CardSummarySchema` both gain a dump-only `assignee_id` field (R16.3), serialized the same way `label_ids` already is.

`membership_service.remove_member` (R4.8) is extended to also clear `assignee_id` on every Card on that Board currently assigned to the removed User, inside the same transaction as the membership deletion, so a removed member is never left as the dangling Assignee of a Card they can no longer see (R16.6). A Card's `assignee_id` is a single nullable column, never a list, so "replace rather than add" (R16.7) falls out of a plain column assignment with no further logic needed.

### My Tasks Listing (Requirement 22)

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/cards/mine` | token | List every Card, across every Board, assigned to the requesting User (R22) |

Cards are otherwise always addressed through their owning Board/Column path (`/api/boards/<board_id>/columns/<column_id>/cards/...`); "my assigned Cards across every Board" has no single Board/Column to nest under, so this is a cross-Board query served by a second `Blueprint` object (`my_cards_bp`), defined alongside the existing `cards_bp` in `app/blueprints/cards/routes.py` and registered at `url_prefix="/api/cards"` — distinct from `cards_bp`'s own `/api/boards` prefix, the same one-feature-directory-two-Blueprint-objects pattern `profile_bp` (R21) already uses inside `users/`.

`card_service.list_my_cards(user)` queries `Card` joined through `Column` to `Board`, filtered to `Card.assignee_id == user.id`, ordered by `due_date` ascending with nulls last (R22.3) — no separate BoardMembership check is needed, since R16.6 already guarantees a Card's Assignee is always a current member of its Board (a removed membership clears `assignee_id` in the same transaction), so a stale "member of a Board I've been removed from" case cannot occur here. A new `MyTaskCardSchema` extends the existing `CardSummarySchema` (R3.10) with `board_id` and `board_name`, dumped as a plain array (not the `items`/`pagination` envelope — R22 defines no pagination, and this list is bounded by how many Cards one User can realistically be assigned, unlike Notifications' unbounded growth that motivated R17.12's pagination).

### Notifications (Requirement 17)

A new `notifications` blueprint (Notification_Service) is added, following the same routing/service/schema structure as every other blueprint:

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/notifications` | token | List the requesting User's own Notifications, newest first, paginated via `page`/`per_page` query parameters (R17.7, R17.12, R17.13) |
| GET | `/api/notifications/unread-count` | token | Return `{"unread_count": N}` for the requesting User (R17.8) |
| PATCH | `/api/notifications/<notification_id>/read` | token | Mark one of the requesting User's own Notifications read (R17.9, R17.10) |
| PATCH | `/api/notifications/read-all` | token | Mark all of the requesting User's own Notifications read (R17.9) |

Every one of these four routes scopes its query to `Notification.user_id == current_user.id` directly — there is no separate "ownership" check to bypass, since a Notification belonging to another User is simply never matched by the query. `PATCH .../<notification_id>/read` on an id that exists but belongs to someone else therefore raises `NotificationNotFoundException` (404) for the same reason a mismatched Column/Card id does elsewhere in this API (R17.10), rather than a 403.

**Pagination (R17.12, R17.13, added this round).** `GET /api/notifications` is this app's first endpoint to actually implement the `items`/`pagination` envelope shape `backend.md` Section 3 already documents generically — every other collection endpoint (`GET /api/boards`, a Board's nested Columns/Cards, a Card's Comments) returns a plain array because the design never needed to paginate a genuinely large, unbounded-growth list before Notifications. A new `NotificationListQuerySchema` validates `page` (optional, positive integer, default `1`) and `per_page` (optional, positive integer, default `20`, max `100`) from `request.args` (`backend.md` Section 2's "validate query parameters... whenever they affect application behavior" rule), raising `ValidationError` on anything else (R17.13). `list_notifications(user, page, per_page)` replaces its previous no-argument signature: it runs one `COUNT` query and one `OFFSET`/`LIMIT` query (both still filtered to `Notification.user_id == user.id` and ordered newest-first, R17.7) and returns `(items, total)`; the route computes `total_pages = ceil(total / per_page)` (`0` when `total` is `0`) and dumps `{"items": NotificationResponseSchema(many=True).dump(items), "pagination": {"page": page, "per_page": per_page, "total": total, "total_pages": total_pages}}` as `data` (R17.12). `GET /api/notifications/unread-count` is unaffected — it already returns a single scalar, not a list, so `backend.md`'s "pagination is for genuine top-level collection endpoints" rule was never relevant to it.

**Event-driven generation.** Four of Requirement 17's five triggers are side effects of an existing write, added to the same transaction as that write — so a Notification is never created for a write that is later rolled back — rather than a separate blueprint/endpoint:

- `comment_service.add_comment` (R10.1) calls `notification_service.notify_comment_added(card, comment, actor)` after persisting the Comment; the audience is `{card.assignee_id} ∪ {distinct author_id of every earlier Comment on this Card}`, minus the commenting User themself (R17.1).
- `card_service.update_card` calls `notification_service.notify_card_assigned(card, assignee_id, actor)` when `assignee_id` is present in the request, resolves to a non-null User, differs from the Card's previous Assignee, and differs from `actor` (R17.2).
- `membership_service.invite_member` (R4.1) calls `notification_service.notify_board_invite(board, invited_user, actor)` after creating the BoardMembership (R17.3).

Each `notify_*` function builds one `message` string at call time (e.g. `f'{actor.name} commented on "{card.title}"'`) and inserts one `Notification` row per recipient with that message, the triggering `type`, `board_id`, `card_id` (when applicable), and `actor_id`. The message is never recomputed later, so a Notification still reads correctly after its Card or Comment is deleted (R17.6, R17.11).

**Time-based generation.** `card_due_soon` and `card_stale` (R17.4, R17.5) have no single triggering write — "due today" and "Stale" are conditions of elapsed time, the same reason `is_stale`/`days_in_column` are computed at read time rather than stored (see "Card staleness computation" below). Rather than adding an in-process background scheduler to this app for the first time, a small CLI command, `flask scan-notifications` (`app/jobs/notification_scan.py`), is added for an external scheduler (e.g. OS cron, or a platform's scheduled-job feature) to invoke periodically — out of scope for this feature's HTTP API surface, the same way the position-renormalization job described below is:

```python
def scan_due_and_stale_cards():
    today = date.today()
    for card in Card.query.filter(Card.assignee_id.isnot(None), Card.due_date <= today):
        _notify_once_per_day(card, "card_due_soon", card.assignee_id)
    now = datetime.now(timezone.utc)
    for card in Card.query.filter(Card.assignee_id.isnot(None)):
        is_stale, _ = compute_staleness(card.column_entered_at, now)
        if is_stale:
            _notify_once_per_day(card, "card_stale", card.assignee_id)
```

**`card_due_reminder` (Requirement 19.7, added this round).** Same scan, same `_notify_once_per_day` dedupe helper, one more loop — kept as its own `Card.query` pass (rather than folded into the `card_due_soon` loop above) because its window is the *complement* of that loop's: `card_due_soon` fires from `due_date` onward, while `card_due_reminder` must stop firing once `due_date` arrives, so the two conditions need their own, differently-bounded filter rather than one shared `<=` check:

```python
for card in Card.query.filter(
    Card.assignee_id.isnot(None),
    Card.due_date.isnot(None),
    Card.reminder_lead_time_days.isnot(None),
    Card.due_date > today,
    Card.due_date - timedelta(days=1) * Card.reminder_lead_time_days <= today,
):
    _notify_once_per_day(card, "card_due_reminder", card.assignee_id)
```

The `due_date > today` half of the filter is what keeps this disjoint from `card_due_soon`'s own `due_date <= today` loop — the day a Card becomes due, the reminder stops and the existing due-soon Notification takes over, so a Card is never double-notified for the same calendar day by both loops. `_notify_once_per_day`'s message branch gains a third case: `f'"{card.title}" is due in {days_until_due} day(s).'`

`_notify_once_per_day(card, type_, user_id)` skips creating a Notification when one of that `type` already exists for that `card_id`/`user_id` with `created_at` on today's calendar date, and creates exactly one otherwise. This is a deliberate "at most once per calendar day while the condition holds" dedupe (R17.4, R17.5) rather than a separate "last notified" column: once a Card's due date passes or it goes Stale, the condition stays true across many scans, and re-notifying once per day — not once per scan interval, and not only once ever — is the behavior Requirement 17 calls for.

### `search` blueprint — Search_Service (Requirement 18)

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/search?q=<query>` | token | Search Boards, Columns, Cards, and Comments visible to the requesting User (R18.1) |

Unlike every other blueprint, `search_service.search` has no single owning resource to derive a Board from first — it is itself the authorization boundary (R18.5), so rather than reusing `require_role`, it joins each resource's query directly against `board_memberships` filtered to the requesting User, before the text match is ever applied:

```python
def search(user_id: UUID, query: str) -> SearchResults:
    pattern = f"%{query}%"
    member_board_ids = select(BoardMembership.board_id).where(BoardMembership.user_id == user_id)

    boards = (Board.query
        .filter(Board.id.in_(member_board_ids), Board.name.ilike(pattern))
        .order_by(Board.created_at.desc()).limit(20).all())
    columns = (Column.query
        .filter(Column.board_id.in_(member_board_ids), Column.name.ilike(pattern))
        .order_by(Column.created_at.desc()).limit(20).all())
    cards = (Card.query.join(Column)
        .filter(Column.board_id.in_(member_board_ids), Card.title.ilike(pattern))
        .order_by(Card.created_at.desc()).limit(20).all())
    comments = (Comment.query.join(Card).join(Column)
        .filter(Column.board_id.in_(member_board_ids), Comment.text.ilike(pattern))
        .order_by(Comment.created_at.desc()).limit(20).all())
    return SearchResults(boards=boards, columns=columns, cards=cards, comments=comments)
```

`ilike` gives case-insensitive substring matching (R18.1, R18.8) without a new dependency; each of the four queries is independently capped at 20 rows (R18.6) and ordered newest-first, the same default convention this API already uses for Notifications (R17.7). Because every query filters by `board_id IN member_board_ids` (directly for Board/Column, via a join through `columns` for Card/Comment) *before* the `ilike` match runs, a row from a Board the requesting User has no BoardMembership on is never fetched in the first place — simpler than fetching broadly and filtering after the fact, and it means `SearchResultSchema` can never expose such a row by construction (R18.5, the same derive-then-check shape Requirement 12 establishes for every other resource, specialized here since a search result has no single path-supplied Board id to derive from).

`SearchQuerySchema` (query-string input) validates `q` as 1-100 characters after a server-side `.strip()`, raising the same Marshmallow `ValidationError` every other endpoint raises for a bad request body (400 `VALIDATION_ERROR`, R18.7). `SearchResultSchema` (response) nests four arrays — `boards`, `columns`, `cards`, `comments` — each entry dumping its own identifying field plus its containing Column/Board (and, for a Comment, its Card) id and name/title, per R18.2-R18.4:

```python
class CardSearchResultSchema(Schema):
    id = fields.UUID()
    title = fields.Str()
    column_id = fields.UUID()
    column_name = fields.Str()
    board_id = fields.UUID()
    board_name = fields.Str()

class CommentSearchResultSchema(Schema):
    id = fields.UUID()
    snippet = fields.Str()  # Comment.text, truncated to ~200 chars centered on the match
    card_id = fields.UUID()
    card_title = fields.Str()
    column_id = fields.UUID()
    column_name = fields.Str()
    board_id = fields.UUID()
    board_name = fields.Str()
```

`BoardSearchResultSchema` and `ColumnSearchResultSchema` follow the same shape with fewer ancestor fields (a Board result carries only its own `id`/`name`; a Column result adds `board_id`/`board_name`).

**Scaling note.** At this app's expected data volume, a plain `ilike '%...%'` scan is acceptable without a new index; if Board/Card/Comment counts grow large enough to make it slow, the standard fix is a PostgreSQL `pg_trgm` trigram GIN index per searched column (`CREATE INDEX idx_cards_title_trgm ON cards USING gin (title gin_trgm_ops)`) — deliberately not added now, per `core.md`'s "avoid unnecessary dependencies," since it isn't needed at this app's current scale.

### `analytics` blueprint — Analytics_Service (Requirement 20)

| Method | Path | Min. Role | Description |
|---|---|---|---|
| GET | `/api/boards/<board_id>/analytics` | viewer | Per-Column Card counts, Cards completed This_Week, and per-Member activity (R20.1-R20.5) |
| PATCH | `/api/boards/<board_id>/done-column` | member | Designate a Column (body: `column_id`) as the Board's Done_Column, clearing whichever Column previously held it (R20.8) |
| DELETE | `/api/boards/<board_id>/done-column` | member | Clear the Board's Done_Column designation (R20.9) |

The Done_Column mutation is a board-level singleton resource (`/done-column`, not nested under a specific `/columns/<column_id>`) rather than an extra field on the existing `PATCH /api/boards/<board_id>/columns/<column_id>` rename endpoint, for the same reason Column reorder (R6.1) got its own `/position` sub-resource instead of being folded into rename: "set the Board's one Done_Column" and "clear it" are each a single, self-contained operation, not a partial field patch alongside unrelated fields like `name`.

`analytics_service.set_done_column(board_id, column_id, current_user)` requires `member`, resolves `column_id` against `board_id` first (`ColumnNotFoundException` before authorization, R20.11, consistent with Requirement 12's derive-then-check ordering), then — within one transaction — clears `is_done_column` on every other Column on the Board and sets it on the designated one:

```python
def set_done_column(board_id, column_id, current_user):
    column = Column.query.filter_by(id=column_id, board_id=board_id).first()
    if column is None:
        raise ColumnNotFoundException()
    require_role(current_user, board_id, "member")
    Column.query.filter(Column.board_id == board_id, Column.id != column_id).update(
        {"is_done_column": False}
    )
    column.is_done_column = True
    db.session.commit()
    return column
```

`clear_done_column(board_id, current_user)` requires `member` and sets `is_done_column = False` on whichever Column currently holds it (a no-op, not an error, when no Column currently does — R20.9 describes "leaving the Board with no Done_Column," which is already true in that case).

`analytics_service.get_board_analytics(board_id, current_user)` requires `viewer` (R20.1, R20.6) and computes all three statistics via direct SQLAlchemy aggregate queries against the shared models, with no cached or separately-maintained aggregate table (R20.12):

```python
def get_board_analytics(board_id, current_user):
    require_role(current_user, board_id, "viewer")  # raises BoardNotFoundException first if board_id doesn't exist
    week_start = datetime.now(timezone.utc) - timedelta(hours=168)  # This_Week

    columns = Column.query.filter_by(board_id=board_id).order_by(Column.position).all()
    card_counts_by_column = dict(
        db.session.query(Card.column_id, func.count(Card.id))
        .join(Column, Card.column_id == Column.id)
        .filter(Column.board_id == board_id)
        .group_by(Card.column_id).all()
    )
    column_breakdown = [
        {"column_id": c.id, "name": c.name, "card_count": card_counts_by_column.get(c.id, 0)}
        for c in columns
    ]

    done_column = Column.query.filter_by(board_id=board_id, is_done_column=True).first()
    completed_this_week = (
        Card.query.filter(Card.column_id == done_column.id, Card.column_entered_at >= week_start).count()
        if done_column is not None else 0  # R20.3: no Done_Column -> 0, not an error
    )

    members = (
        db.session.query(User.id, User.name)
        .join(BoardMembership, BoardMembership.user_id == User.id)
        .filter(BoardMembership.board_id == board_id).all()
    )
    created_by_user = dict(
        db.session.query(Card.created_by, func.count(Card.id))
        .join(Column, Card.column_id == Column.id)
        .filter(Column.board_id == board_id, Card.created_at >= week_start)
        .group_by(Card.created_by).all()
    )
    updated_by_user = dict(
        db.session.query(Card.updated_by, func.count(Card.id))
        .join(Column, Card.column_id == Column.id)
        .filter(Column.board_id == board_id, Card.updated_at >= week_start, Card.updated_by.isnot(None))
        .group_by(Card.updated_by).all()
    )
    comments_by_user = dict(
        db.session.query(Comment.author_id, func.count(Comment.id))
        .join(Card, Comment.card_id == Card.id).join(Column, Card.column_id == Column.id)
        .filter(Column.board_id == board_id, Comment.created_at >= week_start)
        .group_by(Comment.author_id).all()
    )
    member_activity = [
        {
            "user_id": m.id,
            "name": m.name,
            "cards_created": created_by_user.get(m.id, 0),
            "cards_updated": updated_by_user.get(m.id, 0),
            "comments_authored": comments_by_user.get(m.id, 0),
        }
        for m in members  # every current member, including all-zero ones (R20.5)
    ]
    return BoardAnalytics(columns=column_breakdown, completed_this_week=completed_this_week, member_activity=member_activity)
```

Each of the four aggregates (`card_counts_by_column`, `created_by_user`, `updated_by_user`, `comments_by_user`) is a single grouped `COUNT` query joined through `columns` to scope it to the requested Board — the same "join to the owning Board, never fetch-then-filter" shape `search_service.search` already uses — rather than N+1 per-Column or per-member queries. "Most recently updated, including a Column move" (R20.4) is satisfied by `updated_at`/`updated_by` as they already stand: every write path that changes a Card (`update_card`, `move_card`) already refreshes both columns, so no new tracking is needed to distinguish a move from any other field edit.

### API documentation (OpenAPI/Swagger) (Requirement 14)

The OpenAPI_Document is generated from the same Marshmallow schemas already used for request validation and response serialization, rather than hand-written or declared separately, so it cannot drift from the real request/response shapes (R14.4). This is done with **apispec**, using its Flask plugin (`apispec.ext.flask.FlaskPlugin`) and Marshmallow plugin (`apispec.ext.marshmallow.MarshmallowPlugin`).

A new, small module, `app/openapi.py`, builds a single `apispec.APISpec` instance targeting OpenAPI 3.0.x at app start-up:

```python
spec = APISpec(
    title="Task Management Backend API",
    version="1.0.0",
    openapi_version="3.0.3",
    plugins=[FlaskPlugin(), MarshmallowPlugin()],
)
spec.components.security_scheme(
    "bearerAuth", {"type": "http", "scheme": "bearer"}
)
```

For each blueprint, `openapi.py` registers that blueprint's existing input/output Marshmallow schema classes (`spec.components.schema(...)`) and each route's path operation (`spec.path(view=..., ...)`), reusing the route functions' existing docstrings and schema references rather than re-declaring the request/response shapes a second time. The `bearerAuth` security scheme (`type: http, scheme: bearer`) matches the existing token-based `@token_required` authentication (R14.6), and every path operation for a protected route lists `bearerAuth` under `security`, which lets the Swagger UI page attach a bearer token to requests against protected endpoints.

Each documented operation's `responses` map enumerates the endpoint's success status together with the specific error statuses it can actually return, per the Error Handling table below — e.g. the Card detail endpoint (`GET /api/boards/<board_id>/columns/<column_id>/cards/<card_id>`) documents `200`, `401`, `403`, and `404`, while an endpoint with no `conflict` path (e.g. Card creation) omits `409` (R14.3).

Two routes expose the generated document, both registered without `@token_required` so they remain reachable regardless of token state (R14.5):

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/openapi.json` | public | Returns `spec.to_dict()` as JSON (R14.1) |
| GET | `/api/docs` | public | Returns a minimal static HTML page embedding Swagger UI (via the `swagger-ui-bundle` static assets, or a CDN-hosted `swagger-ui-dist` build) configured to fetch and render `/api/openapi.json` (R14.2) |

## Data Models

All tables follow `data-model.md`: `snake_case` plural table names, `UUID` primary keys defaulting to a time-ordered v7 value, explicit `created_at`/`updated_at`, explicit FK `ON DELETE` behavior with a supporting index on every FK column, `NUMERIC` fractional `position` columns, and named indexes/constraints using the `idx_`/`fk_`/`uq_`/`ck_` prefixes.

```mermaid
erDiagram
    users {
        uuid id PK
        citext email
        text password_hash
        varchar_100 name
        timestamptz created_at
        timestamptz updated_at
    }
    boards {
        uuid id PK
        varchar_100 name
        uuid created_by FK
        uuid updated_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    board_memberships {
        uuid id PK
        uuid board_id FK
        uuid user_id FK
        board_role role
        timestamptz created_at
        timestamptz updated_at
    }
    columns {
        uuid id PK
        uuid board_id FK
        varchar_255 name
        numeric position
        int version
        boolean is_done_column
        uuid created_by FK
        uuid updated_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    cards {
        uuid id PK
        uuid column_id FK
        varchar_255 title
        text description
        date due_date
        numeric position
        int version
        timestamptz column_entered_at
        uuid created_by FK
        uuid updated_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    labels {
        uuid id PK
        uuid board_id FK
        varchar_50 name
        varchar_20 color
        timestamptz created_at
        timestamptz updated_at
    }
    card_labels {
        uuid card_id FK
        uuid label_id FK
        timestamptz created_at
    }
    notifications {
        uuid id PK
        uuid user_id FK
        varchar_20 type
        text message
        uuid board_id FK
        uuid card_id FK
        uuid actor_id FK
        boolean is_read
        timestamptz created_at
    }
    comments {
        uuid id PK
        uuid card_id FK
        uuid author_id FK
        varchar_2000 body
        timestamptz created_at
        timestamptz updated_at
    }
    attachments {
        uuid id PK
        uuid card_id FK
        uuid uploaded_by FK
        varchar_255 filename
        int file_size_bytes
        text storage_key
        timestamptz created_at
    }
    boards ||--o{ board_memberships : ""
    users ||--o{ board_memberships : ""
    boards ||--o{ columns : ""
    columns ||--o{ cards : ""
    boards ||--o{ labels : ""
    cards ||--o{ card_labels : ""
    labels ||--o{ card_labels : ""
    cards ||--o{ comments : ""
    cards ||--o{ attachments : ""
    users ||--o{ notifications : "receives"
    boards ||--o{ notifications : ""
    cards ||--o{ notifications : ""
```

### `users`

| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT uuidv7()` |
| `email` | `CITEXT` | `NOT NULL UNIQUE` — case-insensitive per data-model.md; satisfies R1.2 |
| `password_hash` | `TEXT` | `NOT NULL` — never serialized (R1.4) |
| `name` | `VARCHAR(100)` | `NOT NULL` — API enforces 1-100 chars (R1.1, R1.3) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

No `deleted_at`: Requirements 1-13 define no account-deletion operation, so a soft-delete column would be speculative (`data-model.md` §2 forbids adding standard columns not required by the spec).

### `boards`

| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT uuidv7()` |
| `name` | `VARCHAR(100)` | `NOT NULL` — 1-100 chars (R3.1, R3.9) |
| `created_by` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` |
| `updated_by` | `UUID` | `NULL REFERENCES users(id) ON DELETE SET NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

No `archived_at`/`deleted_at`: Requirement 3 defines only a hard delete (R3.7, cascading); archiving is not part of this spec, so the column is omitted per `data-model.md` §2.

### `board_memberships`

| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT uuidv7()` |
| `board_id` | `UUID` | `NOT NULL REFERENCES boards(id) ON DELETE CASCADE` — deleting a Board deletes its memberships (R3.7) |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` |
| `role` | `board_role` (native `ENUM('owner','member','viewer')`) | `NOT NULL` — stable, small set per `data-model.md` §3 |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` — serialized as `joined_at` in API responses |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` — bumped on role change |

Constraints/indexes:
- `uq_board_memberships_board_id_user_id UNIQUE (board_id, user_id)` — one membership per User per Board (R4.2)
- `idx_board_memberships_user_id (user_id)` — supports "list my boards" (R3.2)
- `idx_board_memberships_board_id (board_id)` — supports "list this board's members" (R4.10); `board_id` is also the leading column of the unique constraint above, which already serves this pattern, so no separate index is created

### `columns`

| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT uuidv7()` |
| `board_id` | `UUID` | `NOT NULL REFERENCES boards(id) ON DELETE CASCADE` |
| `name` | `VARCHAR(255)` | `NOT NULL` — 1-255 chars (R5.1, R5.6) |
| `position` | `NUMERIC` | `NOT NULL CHECK (position >= 0)` — fractional ordering (R6.1) |
| `version` | `INTEGER` | `NOT NULL DEFAULT 0` — optimistic lock for reorder (R6.3) |
| `is_done_column` | `BOOLEAN` | `NOT NULL DEFAULT false` — marks the Board's single Done_Column, or none (R20.8, R20.9) |
| `created_by` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` |
| `updated_by` | `UUID` | `NULL REFERENCES users(id) ON DELETE SET NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

Constraints/indexes:
- `ck_columns_position_non_negative CHECK (position >= 0)`
- `idx_columns_board_id_position (board_id, position)` — "all Columns on this Board, ordered" (R3.3, R5.1)
- `uq_columns_board_id_done_column UNIQUE (board_id) WHERE (is_done_column)` — a PostgreSQL partial unique index enforcing "a Board has at most one Done_Column at a time" (R20.8) at the database layer, not only in `analytics_service`'s application logic

### `cards`

| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT uuidv7()` |
| `column_id` | `UUID` | `NOT NULL REFERENCES columns(id) ON DELETE CASCADE` |
| `title` | `VARCHAR(255)` | `NOT NULL` — 1-255 chars (R7.1, R7.2) |
| `description` | `TEXT` | `NULL` — unbounded storage type; 10,000-char cap enforced by the input schema only, per `data-model.md` §3 (R7.2) |
| `due_date` | `DATE` | `NULL` — R7.2 specifies an ISO 8601 *date* (not a timestamp), so `DATE` is used rather than `TIMESTAMPTZ` |
| `order` | `FLOAT` | `NOT NULL CHECK ("order" >= 0)` (R7.1, R8.1) |
| `version` | `INTEGER` | `NOT NULL DEFAULT 0` — optimistic lock for move (R8.6) |
| `column_entered_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` — its own column, never derived from `updated_at` (R13.1-R13.3) |
| `assignee_id` | `UUID` | `NULL REFERENCES users(id) ON DELETE SET NULL` — the Card's current Assignee, or none (R16.1-R16.3, R16.7) |
| `reminder_lead_time_days` | `INTEGER` | `NULL CHECK (reminder_lead_time_days > 0 AND reminder_lead_time_days <= 90)` — whole days before `due_date` to surface a reminder Notification; always `NULL` when `due_date` is `NULL` (R19.1-R19.4, enforced at the application layer on every write, not by a cross-column `CHECK` — PostgreSQL `CHECK` constraints cannot reference another row's prior value and this app's migrations avoid trigger-based constraints per `backend.md`'s own layering) |
| `created_by` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` |
| `updated_by` | `UUID` | `NULL REFERENCES users(id) ON DELETE SET NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `deleted_at` | `TIMESTAMPTZ` | `NULL` — soft-deletion marker; every Card read (list/get/move) filters `deleted_at IS NULL` per `data-model.md` §2 |

Constraints/indexes:
- `ck_cards_order_non_negative CHECK ("order" >= 0)`
- `idx_cards_column_id_order (column_id, "order")` — "all Cards in this Column, ordered" (R3.3, R7.1, R8.1)
- `idx_cards_assignee_id (assignee_id)` — supports "clear this User's assignments on membership removal" (R16.6) and a future "cards assigned to me" filter

`ON DELETE SET NULL` (not `CASCADE`) on `assignee_id`: removing a User's account (out of scope for Requirements 1-17, but the FK behavior must still be chosen per `data-model.md` §4) must never delete the Card itself, only clear who it's assigned to — the same reasoning as `updated_by`.

`is_stale` and `days_in_column` (R13.4-R13.6) are **not** stored columns. They are pure functions of `column_entered_at` and the current time, computed synchronously in `card_service` on every read (`get_card`, list-cards-in-column) so they can never drift from `column_entered_at` and never need a background job to stay accurate (R13.6).

### `labels`

| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT uuidv7()` |
| `board_id` | `UUID` | `NOT NULL REFERENCES boards(id) ON DELETE CASCADE` |
| `name` | `VARCHAR(50)` | `NOT NULL` — 1-50 chars (R9.1, R9.2) |
| `color` | `VARCHAR(20)` | `NOT NULL` — see check constraint below |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

Constraints/indexes:
- `ck_labels_color CHECK (color IN ('gray','red','orange','yellow','green','blue','purple'))` — `VARCHAR` + `CHECK`, not a native `ENUM`, because `data-model.md` §3 calls out `labels.color` specifically as a set expected to grow (e.g. new palette entries) and a `CHECK` constraint is a simple migration to extend, unlike an `ENUM`. This fixed 7-value palette is the "Board's predefined set of allowed color values" referenced by R9.1/R9.2 — the set is global and identical for every Board, since no requirement describes per-Board custom palettes.
- `idx_labels_board_id (board_id)` — "all Labels on this Board" (R9.1, R9.9)

### `card_labels` (junction table)

| Column | Type | Constraints |
|---|---|---|
| `card_id` | `UUID` | `NOT NULL REFERENCES cards(id) ON DELETE CASCADE` |
| `label_id` | `UUID` | `NOT NULL REFERENCES labels(id) ON DELETE CASCADE` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

Constraints/indexes:
- `PRIMARY KEY (card_id, label_id)` — the natural composite key; also doubles as the forward-lookup index and as the uniqueness guarantee that makes label assignment idempotent (R9.4)
- `idx_card_labels_label_id (label_id)` — supports the reverse lookup "all Cards with this Label" and the cascade-cleanup query on Label deletion (R9.3)

### `comments`

| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT uuidv7()` |
| `card_id` | `UUID` | `NOT NULL REFERENCES cards(id) ON DELETE CASCADE` |
| `author_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` — deleting a User account must never silently delete their Comment history |
| `body` | `VARCHAR(2000)` | `NOT NULL` — 1-2000 chars, non-whitespace (R10.1, R10.5) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` — refreshed on edit (R10.8) |

Constraints/indexes:
- `idx_comments_card_id_created_at (card_id, created_at)` — "this Card's Comments, oldest first" (R10.2)

### `attachments`

| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT uuidv7()` |
| `card_id` | `UUID` | `NOT NULL REFERENCES cards(id) ON DELETE CASCADE` |
| `uploaded_by` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` |
| `filename` | `VARCHAR(255)` | `NOT NULL` — at most 255 chars (R11.1, R11.6) |
| `file_size_bytes` | `INTEGER` | `NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760)` — 10MB cap enforced again at the DB layer as a last line of defense (R11.1, R11.6) |
| `storage_key` | `TEXT` | `NOT NULL` — opaque reference to the stored file (e.g. object storage key); never exposed in API responses |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` — serialized as the Attachment's upload timestamp |

No `updated_at`: Requirement 11 defines only create and delete, no edit.

Constraints/indexes:
- `ck_attachments_file_size_bytes CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760)`
- `idx_attachments_card_id_created_at (card_id, created_at)` — "this Card's Attachments, by upload time" (R11.2)

### `notifications`

| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT uuidv7()` |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` — the recipient; deleting a User deletes their own Notifications (R17.7) |
| `type` | `VARCHAR(20)` | `NOT NULL` — see check constraint below |
| `message` | `TEXT` | `NOT NULL` — generated and persisted once, at creation time (R17.6, R17.11) |
| `board_id` | `UUID` | `NOT NULL REFERENCES boards(id) ON DELETE CASCADE` — every Notification type has a Board context |
| `card_id` | `UUID` | `NULL REFERENCES cards(id) ON DELETE SET NULL` — present for `comment_added`/`card_assigned`/`card_due_soon`/`card_stale`/`card_due_reminder`, `NULL` for `board_invite`; `SET NULL` (not `CASCADE`) so a deleted Card's Notification still renders from its stored `message` rather than disappearing (R17.11) |
| `actor_id` | `UUID` | `NULL REFERENCES users(id) ON DELETE SET NULL` — the User whose action triggered the Notification (commenter, assigner, inviter); `NULL` for the two time-based types, which no User action triggered |
| `is_read` | `BOOLEAN` | `NOT NULL DEFAULT false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

No `updated_at`: a Notification's only post-creation change is `is_read`, which does not need its own change-timestamp per this spec.

Constraints/indexes:
- `ck_notifications_type CHECK (type IN ('comment_added', 'card_assigned', 'board_invite', 'card_due_soon', 'card_stale', 'card_due_reminder'))` — `VARCHAR` + `CHECK`, not a native `ENUM`, since this set is expected to grow as new Notification types are added, per `data-model.md` §3's `labels.color` precedent. `card_due_reminder` (R19.7, added this round) is appended to the existing set via a plain `CHECK` migration, exactly the kind of low-cost extension this choice over a native `ENUM` was made for.
- `idx_notifications_user_id_created_at (user_id, created_at)` — "this User's own Notifications, newest first" (R17.7)
- `idx_notifications_user_id_is_read (user_id, is_read)` — "this User's unread count" (R17.8), and the `read-all` bulk update's `WHERE` clause
- `idx_notifications_card_id_type (card_id, type)` — supports `_notify_once_per_day`'s existence check for a given Card and Notification type

### Position-based ordering and optimistic locking (R6, R8, R13)

`columns.position` is `NUMERIC` and `cards.order` is `FLOAT`; either lets a moved item take the midpoint of its new neighbors with a single-row update instead of renumbering every sibling, the fractional-ordering-column rationale `data-model.md` §3 lays out. `cards.order`'s `FLOAT` type is a deliberate, requested deviation from that section's own "`NUMERIC`/`DECIMAL`, not `INTEGER`" wording (which names exact-arithmetic types without ruling `FLOAT` out directly) — accepting `FLOAT`'s binary rounding error on repeated bisection as a tradeoff for this column specifically. `reorder_columns` and `move_card` each:

1. Open a single transaction.
2. Lock the affected rows (`SELECT ... FOR UPDATE` on the Board's Columns, or the source+target Columns' live, non-deleted Cards).
3. Re-check the caller-supplied `version` against the stored `version` for the item being moved; a mismatch raises `StalePositionException` (409) without writing anything (R6.3, R8.6).
4. Compute the new `position`/`order` as the midpoint between the two siblings that will flank the moved item at the target index (or a `-1`/`+1` style gap if at either end), update the moved row's `position`/`order` and `version += 1`, and commit.
5. A periodic maintenance job (outside the request path) renormalizes a Column's/Board's `position`/`order` values back to evenly-spaced integers when gaps become too small to bisect, per `data-model.md` §3; this job is out of scope for this feature's API surface and is not part of the task list below.

Because only the moved row's `position`/`order`/`version` is rewritten (not every sibling's), "every other Column/Card whose relative order is affected" (R6.2, R8.2) is satisfied by the `ORDER BY position`/`ORDER BY "order"` read path, not by rewriting those rows — their stored values are unchanged, but their *rank* changes relative to the moved item's new value. This keeps the write narrow (one row) while still presenting the correct full order on every subsequent read.

### Card staleness computation (R13)

`card_service` exposes a pure helper used by every Card read path:

```python
STALE_THRESHOLD_HOURS = 120

def compute_staleness(column_entered_at: datetime, now: datetime) -> tuple[bool, Decimal]:
    elapsed_hours = max((now - column_entered_at).total_seconds() / 3600, 0)
    is_stale = elapsed_hours >= STALE_THRESHOLD_HOURS
    days_in_column = Decimal(elapsed_hours / 24).quantize(Decimal("0.01"), rounding=ROUND_DOWN)
    return is_stale, max(days_in_column, Decimal("0.00"))
```

`create_card` sets `column_entered_at = now()` (R13.1). `move_card` sets `column_entered_at = now()` only when `target_column_id != card.column_id`; the within-column reorder path never touches it (R13.2, R13.3). The input schemas for create/update never define `column_entered_at`, `is_stale`, or `days_in_column` as writable fields, so any such keys in a request body are dropped by Marshmallow's `load()` before reaching the service, satisfying R13.7 structurally rather than by an extra runtime check.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The acceptance-criteria prework above showed nearly every criterion in Requirements 1-13 is a universal rule over the input space (any email, any role, any board shape, any elapsed time) rather than a one-off scenario, so property-based testing applies broadly to this feature's service layer. A small number of criteria describe pure wiring/configuration (e.g. "only register/login are public") or transaction atomicity under a forced mid-write failure; those are called out as integration/unit tests instead, in the Testing Strategy below. The property reflection step consolidated criteria that test the same underlying mechanism (e.g. the role-hierarchy check, the not-found-before-authorization check, and the position-reorder algorithm are each implemented once and used by many endpoints) into single, more general properties, rather than repeating the same assertion once per endpoint.

### Property 1: Registration success

For any email (1-254 chars, valid format) not already belonging to a User, any password (8-128 chars), and any name (1-100 chars), registering creates a User and returns that User's id, email, and name.

**Validates: Requirements 1.1**

### Property 2: Duplicate email rejected

For any two registration requests whose emails are equal under case-insensitive comparison, the second request is rejected with a conflict error and no second User is created.

**Validates: Requirements 1.2**

### Property 3: Password confidentiality

For any registered User, no API response at any time contains the plaintext password, and the persisted credential is a hash that does not equal the plaintext password.

**Validates: Requirements 1.4**

### Property 4: Login round trip

For any registered User and their correct password, logging in succeeds and returns a token together with that User's id, email, and name.

**Validates: Requirements 2.1**

### Property 5: Authentication error non-disclosure

For any well-formed email/password pair that does not match an existing User's credentials — whether the email is unknown or the password is wrong for a known email — login is rejected with the same authentication-error code and message.

**Validates: Requirements 2.4**

### Property 6: Protected-endpoint token enforcement

For any protected endpoint and any request carrying no token, a malformed token, or an expired token, the request is rejected with an authentication-required error and the endpoint's underlying operation is never executed.

**Validates: Requirements 2.6**

### Property 7: Board creation grants ownership

For any authenticated User and any valid Board name, creating a Board also creates a BoardMembership for that User with role `owner`.

**Validates: Requirements 3.1**

### Property 8: Derived-collection accuracy

For any User, the Board list returned contains exactly the Boards for which that User has a BoardMembership; for any Board, the member list returned contains exactly its BoardMemberships' user id/name/email/role; for any Card, the returned `label_ids` equal its actual assigned Label ids and `comment_count` equals its actual Comment row count.

**Validates: Requirements 3.2, 4.10, 7.4**

### Property 9: Ordered-collection consistency

For any Board's Columns, a Column's Cards, a Card's Comments, or a Card's Attachments, the collection returned by the corresponding read endpoint is ordered non-decreasing by its documented ordering key (`position` for Columns, `order` for Cards; `created_at` for Comments; upload timestamp for Attachments).

**Validates: Requirements 3.3, 10.2, 11.2**

### Property 10: Cascading deletion

For any Board, Column, or Card that is deleted, every descendant record reachable through the documented parent-child hierarchy (Columns, Cards, Labels, Comments, Attachments, Card-Label associations, BoardMemberships, as applicable to that resource's descendants) no longer exists afterward. For any Label that is deleted, every Card-Label association referencing it no longer exists afterward, while the associated Cards themselves are unaffected.

**Validates: Requirements 3.7, 5.3, 7.5, 9.3**

### Property 11: Request validation rejection

For any create or update request to a User (registration or login), Board, Column, Card, Label, Comment, Attachment, or BoardMembership-role, where at least one submitted field falls outside that field's documented bounds (missing, empty, whitespace-only, too short, too long, wrong format, or not among the allowed values), the request is rejected with a validation error identifying every such field, and no resource is created or modified as a result.

**Validates: Requirements 1.3, 2.3, 3.9, 4.5, 5.6, 6.5, 7.2, 8.5, 9.2, 10.5, 11.6**

### Property 12: Membership role assignment

For any Board owner inviting an existing, not-yet-member registered User with role `member` or `viewer`, or changing an existing non-owner BoardMembership's role to `member` or `viewer`, the target BoardMembership's role equals the requested role afterward.

**Validates: Requirements 4.1, 4.6**

### Property 13: Duplicate invite conflict

For any email that already holds a BoardMembership on a Board, a repeated invitation for that email on that Board is rejected with a conflict error, and the Board's membership rows are unchanged.

**Validates: Requirements 4.2**

### Property 14: Membership removal

For any existing non-owner BoardMembership removed by the Board's owner, no BoardMembership row for that User/Board pair exists afterward.

**Validates: Requirements 4.8**

### Property 15: Sole-owner protection

For any Board with exactly one `owner` BoardMembership, a request to change that membership's role to something else or to remove it is rejected with a conflict error, and the membership's role and existence are unchanged.

**Validates: Requirements 4.9**

### Property 16: Sibling append ordering

For any Board's existing Columns, creating a new Column assigns it a `position` greater than every existing Column's `position` on that Board. For any Column's existing (non-deleted) Cards, creating a new Card assigns it an `order` greater than every existing Card's `order` in that Column. In both cases the sibling count increases by exactly one.

**Validates: Requirements 5.1, 7.1**

### Property 17: Resource field update

For any Column renamed with a valid name, the Column's `name` equals the submitted value afterward. For any Card updated with a valid combination of title, description, and/or due_date, each submitted field equals its new value on the Card afterward, and any field not submitted is unchanged.

**Validates: Requirements 5.2, 7.3**

### Property 18: Reorder/move algorithm correctness

For any Board with its Columns, and any valid target position, moving a Column to that target position results in the moved Column occupying that position when all of the Board's Columns are read back ordered by `position`, with every other Column's relative order among themselves unchanged. For any Card and any valid target Column (on the same Board) and target position, moving the Card results in the Card occupying that Column and position when the target Column's (non-deleted) Cards are read back ordered by `order`, with every other Card in the source and target Columns keeping its relative order among the Cards that did not move.

**Validates: Requirements 6.1, 8.1**

### Property 19: Concurrent reorder conflict detection

For any Column reorder or Card move whose request is based on a `version` that no longer matches the row's current stored `version` (because a concurrent reorder/move already advanced it), the request is rejected with a conflict error and no Column's `position` or Card's `order` changes as a result.

**Validates: Requirements 6.3, 8.6**

### Property 20: Cross-board move rejection

For any Card move request whose target Column belongs to a different Board than the Card's current Column, the request is rejected with a validation error and the Card's Column and `order` are unchanged.

**Validates: Requirements 8.3**

### Property 21: Label creation

For any valid Label name (1-50 chars) and any color drawn from the Board's predefined allowed color set, creating the Label on a Board succeeds, and the stored Label's `name` and `color` equal the submitted values.

**Validates: Requirements 9.1**

### Property 22: Label assignment idempotence and board-scoping

For any Card and Label belonging to the same Board, assigning the Label to the Card one or more times in sequence results in exactly one Card-Label association existing afterward, with no error raised on repeat assignment. For any Card and Label belonging to different Boards, an assignment request between them is rejected with a validation error and no association is created.

**Validates: Requirements 9.4, 9.5**

### Property 23: Association removal

For any existing Card-Label association removed, or any existing Attachment deleted, by an authorized User, the targeted association or Attachment no longer exists afterward, while the referenced Label/Card and Board remain otherwise unaffected.

**Validates: Requirements 9.6, 11.3**

### Property 24: Comment/attachment actor-and-timestamp recording

For any valid Comment added to a Card, the Comment's author equals the submitting User and its `created_at` equals the time of creation. For any valid Attachment added to a Card, the Attachment's uploader equals the submitting User and its upload timestamp equals the time of creation.

**Validates: Requirements 10.1, 11.1**

### Property 25: Comment deletion authorization

For any Comment, a deletion request succeeds when the requester is the Comment's author or holds the `owner` role on the Comment's Board, and the Comment no longer exists afterward; for any other requester, the request is rejected with a forbidden error and the Comment is unchanged.

**Validates: Requirements 10.3, 10.4**

### Property 26: Board derivation correctness

For any Column, Card, Label, Comment, or Attachment, the Board id derived by following its documented parent-child relationship (a Column's or Label's own `board_id`; a Card's Column's `board_id`; a Comment's or Attachment's Card's Column's `board_id`) equals that resource's true owning Board.

**Validates: Requirements 12.1**

### Property 27: Not-found precedence

For any request referencing a Board, Column, Card, Label, Comment, Attachment, or BoardMembership identifier that does not exist, or that exists but does not belong to the parent resource or Board identifier specified elsewhere in the request path, the request is rejected with a not-found error, and this rejection occurs without evaluating the requesting User's BoardMembership.

**Validates: Requirements 3.8, 4.3, 4.7, 5.5, 7.7, 7.8, 8.4, 9.7, 9.9, 10.7, 11.5, 12.2**

### Property 28: Role-hierarchy authorization

For any protected operation that declares a minimum required role on its derived Board (`viewer` for reads, `member` for standard writes, `owner` for Board update/delete and membership management), and any requesting User: the operation is permitted if and only if the User holds a BoardMembership on that derived Board with a role at or above the required level in the hierarchy `owner > member > viewer`; otherwise the request is rejected with a forbidden error and no state is mutated, regardless of any Board identifier supplied elsewhere in the request.

**Validates: Requirements 3.4, 3.6, 4.4, 5.4, 6.4, 7.6, 8.7, 9.8, 10.6, 11.4, 12.3, 12.4**

### Property 29: Column-entered-at lifecycle

For any Card, `column_entered_at` equals the creation timestamp immediately after the Card is created; equals the move timestamp immediately after the Card is moved to a Column different from its then-current Column; and is unchanged immediately after the Card is reordered to a different position within its then-current Column.

**Validates: Requirements 13.1, 13.2, 13.3**

### Property 30: Staleness computation

For any Card and any instant at which it is read, `is_stale` equals `true` if and only if at least 120 hours have elapsed since the Card's `column_entered_at`, and `days_in_column` equals the elapsed hours divided by 24, floored to 2 decimal places, with a minimum value of 0. For any create or update request that supplies a value for `column_entered_at`, `is_stale`, or `days_in_column`, the supplied value has no effect on the Card's stored or computed fields.

**Validates: Requirements 13.4, 13.5, 13.6, 13.7**

### Property 31: Comment edit authorization

For any Comment, an edit request succeeds only when the requester is the Comment's author, updating its `body` and refreshing `updated_at`; for any other requester — including a Board owner who did not author the Comment — the request is rejected with a forbidden error and the Comment is unchanged. Unlike Property 25 (deletion), the Board `owner` Role grants no override here.

**Validates: Requirements 10.8, 10.9**

### Property 32: Assignee must be a Board member

For any Card and any User, an assignment request succeeds if and only if that User holds a BoardMembership (any Role) on the Card's Board; otherwise the request is rejected with a validation error and the Card's Assignee is unchanged.

**Validates: Requirements 16.1, 16.4**

### Property 33: Assignee replacement, not accumulation

For any Card assigned to User A and then assigned to User B, the Card's Assignee afterward is B alone — never both A and B, and never a list.

**Validates: Requirements 16.7**

### Property 34: Assignee cleared on membership removal

For any User whose BoardMembership on a Board is removed, every Card on that Board whose Assignee was that User has its Assignee cleared to none afterward, and every other Card's Assignee on that Board is unchanged.

**Validates: Requirements 16.6**

### Property 35: Notification audience correctness

For any Comment added to a Card, a Notification is created for a User if and only if that User is the Card's Assignee or has authored an earlier Comment on that Card, and that User is not the Comment's own author. For any Card assignment, a Notification is created for the newly assigned User if and only if that User differs from the User who made the assignment.

**Validates: Requirements 17.1, 17.2**

### Property 36: Notification ownership scoping

For any two distinct Users, a Notification listing, unread-count, or mark-as-read request made by one of them never returns, counts, or mutates a Notification whose `user_id` belongs to the other.

**Validates: Requirements 17.7, 17.8, 17.9, 17.10**

### Property 37: Time-based Notification dedupe

For any Card that has an Assignee and remains due-or-overdue, or remains Stale, across multiple scans of `scan_due_and_stale_cards` within the same calendar day, at most one `card_due_soon` and at most one `card_stale` Notification exists for that Card for that day, regardless of how many times the scan runs.

**Validates: Requirements 17.4, 17.5**

### Property 38: Search authorization scoping

For any search query and any User, every returned Board, Column, Card, and Comment belongs to a Board on which that User holds a BoardMembership of any Role; no Board, Column, Card, or Comment belonging to a Board the User has no BoardMembership on is ever returned, regardless of whether its name, title, or text matches the query.

**Validates: Requirements 18.1, 18.5**

### Property 39: Reminder Lead Time is never set without a due date

For any sequence of updates applied to a Card (in any order: setting `due_date`, clearing `due_date`, setting `reminder_lead_time_days`, clearing `reminder_lead_time_days`), the Card's `reminder_lead_time_days` is non-null after that sequence only if its `due_date` is also non-null at that same point — there is no reachable state with a non-null `reminder_lead_time_days` and a null `due_date`.

**Validates: Requirements 19.2, 19.4**

### Property 40: Done-Column singleton invariant

For any Board, at most one of its Columns has `is_done_column = true` at any point in time. For any Board that already has a Done_Column, designating a different Column as the Board's Done_Column results in exactly the newly designated Column holding the flag afterward, with the previously designated Column's flag cleared.

**Validates: Requirements 20.8, 20.9**

### Property 41: Analytics aggregation accuracy

For any Board, the per-Column Card counts returned by its analytics equal that Board's actual Card counts grouped by Column. For any Board and any User holding a BoardMembership on it, the returned per-member activity entry's Cards-created, Cards-updated, and Comments-authored counts each equal that User's actual, directly-counted activity on that Board within This_Week, and every current Board member appears in the list exactly once, including a member whose three counts are all 0.

**Validates: Requirements 20.1, 20.4, 20.5**

## Error Handling

All services raise typed exceptions from `app/exceptions.py`; a single global Flask error handler maps each to the `{"error": {"code", "message", "fields"?}}` envelope and HTTP status, per `backend.md` Sections 3 and 5. No service ever constructs an HTTP response directly.

| Exception | HTTP | `code` | Raised when |
|---|---|---|---|
| `ValidationError` (Marshmallow / service-layer cross-field check) | 400 | `VALIDATION_ERROR` | Any schema `.load()` failure (R1.3, R2.3, R3.9, R4.5, R5.6, R6.5, R7.2, R8.5, R9.2, R9.12, R10.5, R11.6, R17.13, R18.7, R21.4); also raised by `card_service.update_card` (not Marshmallow) when `reminder_lead_time_days` is set outside 1-90 (R19.3) or set while the Card's resulting `due_date` is null (R19.2) |
| `CrossBoardReferenceException` | 400 | `CROSS_BOARD_REFERENCE` | Move targets a Column on a different Board (R8.3); Label/Card on different Boards (R9.5) |
| `AuthenticationFailedException` | 401 | `AUTHENTICATION_FAILED` | Login with unknown email or wrong password (R2.4) |
| `IncorrectPasswordException` | 401 | `AUTHENTICATION_FAILED` | Password change's `current_password` doesn't match the authenticated User's stored hash (R15.2) |
| `AuthenticationRequiredException` | 401 | `AUTHENTICATION_REQUIRED` | Missing/malformed/expired token on a protected route (R2.6) |
| `NotBoardMemberException` | 403 | `FORBIDDEN` | Requester has no BoardMembership on the derived Board (R3.4, R4.11, R12.4, R20.6) |
| `InsufficientRoleException` | 403 | `FORBIDDEN` | Requester's role is below the operation's minimum (R3.6, R4.4, R5.4, R6.4, R7.6, R8.7, R9.8, R10.6, R11.4, R20.10) |
| `CommentDeleteForbiddenException` | 403 | `FORBIDDEN` | Requester is neither the Comment's author nor the Board owner (R10.4) |
| `CommentEditForbiddenException` | 403 | `FORBIDDEN` | Requester did not author the Comment they are trying to edit (R10.9) |
| `InvalidAssigneeException` | 400 | `INVALID_ASSIGNEE` | Assignment target has no BoardMembership on the Card's Board (R16.4) |
| `NotificationNotFoundException` | 404 | `NOTIFICATION_NOT_FOUND` | Notification id does not exist, or does not belong to the requesting User (R17.10) |
| `UserNotFoundException` | 404 | `USER_NOT_FOUND` | Invited email matches no registered User (R4.3) |
| `BoardNotFoundException` | 404 | `BOARD_NOT_FOUND` | Board id does not exist (R3.8, R20.7) |
| `MembershipNotFoundException` | 404 | `MEMBERSHIP_NOT_FOUND` | Target User has no BoardMembership on the Board (R4.7) |
| `ColumnNotFoundException` | 404 | `COLUMN_NOT_FOUND` | Column id missing or not on the path's Board (R5.5, R7.8, R8.4, R20.11) |
| `CardNotFoundException` | 404 | `CARD_NOT_FOUND` | Card id missing or not on the path's Column/Board (R7.7) |
| `LabelNotFoundException` | 404 | `LABEL_NOT_FOUND` | Label id missing or not on the path's Board (R9.9, R9.11) |
| `LabelAssignmentNotFoundException` | 404 | `LABEL_ASSIGNMENT_NOT_FOUND` | Removing a non-existent Card-Label association (R9.7) |
| `CommentNotFoundException` | 404 | `COMMENT_NOT_FOUND` | Comment id missing or not on the path's Card (R10.7) |
| `AttachmentNotFoundException` | 404 | `ATTACHMENT_NOT_FOUND` | Attachment id missing or not on the path's Card (R11.5) |
| `EmailAlreadyRegisteredException` | 409 | `CONFLICT` | Case-insensitive duplicate email at registration (R1.2) or profile update (R21.3) |
| `MembershipAlreadyExistsException` | 409 | `CONFLICT` | Invited email already a member of the Board (R4.2) |
| `SoleOwnerConflictException` | 409 | `CONFLICT` | Role-change/removal would leave zero owners (R4.9) |
| `StalePositionException` | 409 | `STALE_POSITION` | `version` mismatch on Column reorder or Card move (R6.3, R8.6) |
| Unhandled exception | 500 | `INTERNAL_ERROR` | Any unexpected failure; logged with request id/endpoint/board_id/card_id context, never with passwords or tokens |

All exceptions in the 400-409 range are "expected business failures" per `backend.md` Section 5 and are raised from the service layer, never from route handlers. Every multi-row write (Board/Column/Card delete cascades, Column reorder, Card move) runs inside one transaction that is rolled back in full on any failure, so a reorder or cascading delete never leaves the database in a partially-applied state (R6.2, R8.2).

## Testing Strategy

### Property-based tests

The 41 properties above are each implemented as a single property-based test using **Hypothesis** (Python's property-based testing library, matching the Flask/SQLAlchemy stack). Each test:

- Runs a minimum of 100 generated examples per execution.
- Is tagged with a comment referencing its design property: `# Feature: task-management-backend, Property N: <property title>`.
- Exercises the relevant service function(s) directly (not through HTTP) against a test database transaction that is rolled back after each example, so property tests stay fast and isolated from the web layer.
- Uses Hypothesis strategies to generate the varying inputs called out in each property (board/column/card shapes, role assignments, position values, name/text/color/date strings including boundary and malformed values, elapsed-time deltas for staleness, and concurrent-version scenarios simulated by pre-advancing a row's `version`).

### Unit tests

Unit tests cover specific examples, wiring, and cases that are not meaningfully varied by input:

- Route-level wiring: each endpoint requires `@token_required` except `/api/auth/register` and `/api/auth/login` (R2.5) — enumerated directly against the registered routes rather than generated.
- Token expiry boundary: a token issued at `t` is valid at `t + 86399s` and expired at `t + 86400s` (R2.2).
- Response envelope shape: a sample success response has `{"data": ...}`; a sample error response has `{"error": {"code", "message"}}` and, for validation errors, `"fields"`.
- Error-code-to-status mapping: one example per exception type in the Error Handling table above.
- Schema-level field exclusions: `password_hash`, `storage_key`, and raw membership/invite internals never appear in any dumped response.

### Integration tests

Integration tests cover transactional atomicity and multi-component wiring that does not vary meaningfully with input content:

- Column reorder and Card move: force a failure partway through the multi-row update (e.g. by raising inside a mocked second write) and verify the transaction rolls back with no partial position change (R6.2, R8.2).
- Board deletion cascade: one end-to-end example verifying every descendant table (columns, cards, card_labels, comments, attachments, board_memberships) is empty for that board id after deletion, exercised through the full HTTP stack once as a smoke check in addition to the `Property 10` unit-level property test.
- File storage integration for Attachments: verify an uploaded file is retrievable by its stored `storage_key` and that deleting an Attachment removes the underlying stored object (mocked storage backend, 1-2 examples).
- OpenAPI document generation (R14.1, R14.3, R14.4): one integration test asserts `GET /api/openapi.json` returns a 200 with a body that parses as valid JSON conforming to the OpenAPI document structure, and that it includes a path entry for every route registered on the Flask app.
- Documentation route accessibility (R14.5): one integration test asserts `GET /api/openapi.json` and `GET /api/docs` both return a successful response when called with no `Authorization` header, confirming neither route is gated by `@token_required`.

### Why some criteria are not property tests

Requirements 2.2 (fixed 24h token boundary), 2.5 (static route-to-auth wiring), 6.2/8.2 (transaction atomicity under a forced failure) do not vary meaningfully with input content — running them with 100 random inputs would not find more bugs than one or two targeted examples — so they are unit or integration tests instead, per the decision guide in this project's testing conventions.

### Testing additions for Requirements 16 and 17

- Properties 32-37 above are implemented the same way as Properties 1-31: Hypothesis-driven, against the service layer directly.
- Unit test: `flask scan-notifications` run twice within the same mocked "today" against the same due/Stale Card creates exactly one `card_due_soon` and one `card_stale` Notification in total, not two of each (R17.4, R17.5 boundary case for Property 37).
- Unit tests (R17.12, R17.13, added this round, no new Property — a straightforward offset/limit boundary, the same category as the token-expiry and transaction-atomicity cases the design's "Why some criteria are not property tests" section already excludes): a User with 25 Notifications requesting `page=2&per_page=20` gets the remaining 5 items and `{"page": 2, "per_page": 20, "total": 25, "total_pages": 2}`; omitting both query parameters defaults to `page=1&per_page=20`; `page=0`, a non-integer `per_page`, and `per_page=101` each return 400.

### Testing additions for Requirement 19

- Property 39 is implemented the same way as Properties 1-38: Hypothesis-driven, generating interleaved sequences of `due_date`/`reminder_lead_time_days` updates (including both-in-one-request) against `card_service.update_card` directly.
- Unit test: `flask scan-notifications`, run against a Card with `due_date` 3 days out and `reminder_lead_time_days = 7`, creates exactly one `card_due_reminder` Notification per scan-day and none on or after `due_date` itself (the `card_due_soon` boundary from R17.4 takes over at that point) — covering the `due_date > today` half of the new filter that keeps the two loops disjoint.
- Unit test: a request that clears `due_date` and omits `reminder_lead_time_days` on a Card that previously had both set results in both fields null afterward (R19.4's "regardless of whether the request itself mentions Reminder_Lead_Time" clause), exercised as a direct example alongside Property 39's generated cases.
- Integration test: deleting a Card that has an existing `comment_added`/`card_assigned` Notification leaves that Notification's row and `message` intact with `card_id` now `NULL` (R17.11), exercised end-to-end through `DELETE .../cards/<card_id>` followed by `GET /api/notifications`.
- Integration test: `membership_service.remove_member` on a User who is the Assignee of two Cards on that Board clears both Cards' `assignee_id` within the same transaction as the membership removal (R16.6), including a forced-failure rollback case alongside the existing R6.2/R8.2 atomicity tests.

### Testing additions for Requirement 20

- Properties 40-41 are implemented the same way as Properties 1-39: Hypothesis-driven, against `analytics_service` directly, with Property 41's `card_counts_by_column`/`created_by_user`/`updated_by_user`/`comments_by_user` dicts compared against a Python-side ground-truth count computed from the same generated fixture data, not re-derived via a second SQL query.
- Unit test: a Board with no Done_Column returns a "completed this week" count of 0 rather than an error (R20.3), exercised as a direct example alongside Property 41's generated cases.
- Unit test: designating a Column as a Board's Done_Column when a different Column already holds it leaves exactly the newly designated Column flagged afterward (R20.8 boundary case for Property 40).

### Testing additions for Requirement 21

No new Correctness Property is added for Requirement 21 — profile view/update is a straightforward CRUD pair over a single row, the same category as Requirement 15 (Password Change), which likewise added only unit tests. Unit tests: `GET /api/users/me` returns the authenticated User's own `id`/`email`/`name` with no `password`/`password_hash` key present (R21.1); `PATCH /api/users/me` with a valid name and email updates both and the response reflects them (R21.2); re-submitting the User's own current email alongside a new name succeeds rather than conflicting with itself (R21.3 self-exclusion case); submitting an email already registered to a different User returns 409 and leaves the row unchanged (R21.3); missing/empty/over-length name and missing/malformed/over-length email each return 400 identifying the field (R21.4); no token returns 401 (R21.6).

### Testing additions for Requirement 22

No new Correctness Property is added — "return the subset of Cards matching a filter, ordered one way" is the same category of straightforward query Requirement 18 (Global Search) already covers with plain integration tests rather than a Hypothesis property. Unit/integration tests: a User assigned Cards on two different Boards gets both, each with its own `board_id`/`board_name` (R22.1, R22.2); a User with no assigned Cards gets `[]` (R22.4); Cards with a `due_date` sort before Cards without one, and among dated Cards the earliest `due_date` sorts first (R22.3); a Card assigned to a different User is never included (R22.1 negative case); no token returns 401 (R22.5).
