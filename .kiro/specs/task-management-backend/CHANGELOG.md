# Changelog

## V1 - Initial Release
- Initial requirements.md generated, covering Requirements 1-12: user registration, user authentication, board management, board membership management, column management, column reordering, card management, card move and reorder, label management and assignment, comment management, attachment management, and cross-resource authorization consistency.

## V2 - 2026-11-12
### Changes
- Added Requirement 13 (Card Staleness Indicator) to requirements.md after the initial release.

### Reason
- Per user request, to flag cards that have remained in the same column for an extended period so board members can identify work that may be stuck or forgotten.

### Impact
- Affected requirements: Requirement 13 (new). Glossary updated with `Column_Entered_At` and `Stale` definitions, and the `Card_Service` description extended to cover staleness computation.
- Affected design: none yet (design.md not yet created at time of this change).
- Affected implementation tasks: none yet (tasks.md not yet created at time of this change).

## V3 - 2026-11-12
### Changes
- Added Requirement 14 (API Documentation) to requirements.md.
- Added the corresponding "API documentation (OpenAPI/Swagger) (Requirement 14)" design section to design.md, describing OpenAPI generation via `apispec` from the existing Marshmallow schemas, the `bearerAuth` security scheme, and the public `/api/openapi.json` and `/api/docs` routes.
- tasks.md to be updated next to add the implementation task(s) for Requirement 14; not yet done at time of this entry.

### Reason
- Per user request, to publish a machine-readable OpenAPI spec and Swagger UI for the API, requested mid-implementation while tasks 1.1-1.4 were in progress.

### Impact
- Affected requirements: Requirement 14 (new).
- Affected design: new "API documentation (OpenAPI/Swagger) (Requirement 14)" section under Components and Interfaces, plus corresponding additions to the Testing Strategy section.
- Affected implementation tasks: new task(s) to be added to tasks.md (not yet done at time of this entry).

## V4 - 2026-11-12
### Changes
- Switched the authentication token format from an opaque `itsdangerous`-signed blob to a JSON Web Token (JWT, RFC 7519), issued and verified with PyJWT (HS256, `SECRET_KEY`), carrying the registered `sub`/`iat`/`exp` claims.
- Added a new binding rule to `backend.md` Section 4 (Authentication & Authorization) stating JWT/PyJWT/HS256 as the required token format, since the steering document previously left the token implementation unspecified.
- Updated design.md's "`users` blueprint — Auth_Service" section with a new "Authentication token format" note describing the JWT claims and the `generate_token`/`verify_token` implementation.
- Implementation: rewrote `app/extensions.py`'s `generate_token`/`verify_token` to use `jwt.encode`/`jwt.decode` instead of `itsdangerous.URLSafeTimedSerializer`; replaced `itsdangerous==2.2.0` with `PyJWT==2.15.1` in `requirements.txt`; added a `SECRET_KEY` length note to `.env.example`. `token_required` and every call site (`g.current_user`, test helpers' `generate_token(user.id)`) were unchanged, since the function signatures and behavior are identical from the caller's perspective. Full test suite (71 tests) re-run and passing after the change.

### Reason
- Per user request, to let the frontend read a token's own expiry (via the standard `exp` claim) instead of the frontend tracking its own separately-computed expiry estimate, which the previous opaque-token design required.

### Impact
- Affected requirements: none. Requirement 2 (User Authentication) describes only observable behavior (a token is issued, is valid for 24 hours, and is rejected once expired) and does not name a token implementation, so no requirements.md change was needed.
- Affected design: the "`users` blueprint — Auth_Service" section (new "Authentication token format" note).
- Affected implementation: `app/extensions.py`, `requirements.txt`, `.env.example`. No task in tasks.md needed renumbering; Task 4.1's already-completed implementation was modified in place, per `change-management.md` Section 5 (implementation change, not a specification change).

## V5 - 2026-11-14
### Changes
- Added CORS support: `flask_cors.CORS(app, origins=app.config["CORS_ORIGINS"], supports_credentials=True)` wired into the app factory (`app/__init__.py`); a new `CORS_ORIGINS` setting in `app/config.py` (comma-separated allowlist from the `CORS_ORIGINS` env var, defaulting to `http://localhost:3000` in `DevelopmentConfig`, empty in the base `Config`); `Flask-Cors==6.0.5` added to `requirements.txt`; `.env`/`.env.example` documented with the new variable.
- New "Cross-Origin Resource Sharing (CORS)" subsection added to design.md's Architecture section.

### Reason
- Bug fix: running `task-management-frontend`'s dev server against this API from a different origin (e.g. `localhost:3050` against the API on `localhost:5050`) failed every request with a browser CORS error (`No 'Access-Control-Allow-Origin' header is present`), since the backend sent no CORS headers at all. Discovered while manually driving both apps together for the user.

### Impact
- Affected requirements: none. No Requirement describes cross-origin transport behavior; this is plumbing the frontend's `fetch` calls need to work at all, not a change to any endpoint's business behavior.
- Affected design: new "Cross-Origin Resource Sharing (CORS)" subsection under Architecture.
- Affected implementation: `app/__init__.py`, `app/config.py`, `requirements.txt`, `.env`, `.env.example`. No task in tasks.md needed renumbering (implementation change, not a specification change, per `change-management.md` Section 5).

## V6 - 2026-11-18
### Changes
- Added Requirement 15 (Password Change) to requirements.md: an authenticated User can change their password by submitting their current password and a new password.
- Added `PATCH /api/auth/password` to the `users` blueprint (Auth_Service): `ChangePasswordSchema` (`current_password`, `new_password` 8-128 chars) in `app/blueprints/users/schema.py`; `change_password(user, data)` in `app/blueprints/users/service.py` (verifies `current_password` via `check_password_hash`, raises `IncorrectPasswordException` on mismatch, else hashes and persists `new_password`); the route in `app/blueprints/users/routes.py` (`@token_required`, returns the updated User via the existing `UserResponseSchema`).
- Added `IncorrectPasswordException` to `app/exceptions.py` (code `AUTHENTICATION_FAILED`, distinct message from a failed login) and to `error_handlers.py`'s `_EXCEPTION_STATUS_MAP` (401).
- Added `tests/blueprints/users/` (new — no route tests existed yet for this blueprint): 5 tests covering success, wrong current password, missing/too-short `new_password`, and missing token.
- Updated design.md's `users` blueprint table and Error Handling table; added Task 21 (with subtasks 21.1-21.3) to tasks.md, renumbering the former Task 21 (Final checkpoint) to Task 22, and added wave entries 27-29 to the Task Dependency Graph.

### Reason
- Per user request: a user should be able to see their name in the frontend and, from a menu there, change their password. This version adds the backend endpoint that feature calls; see `task-management-frontend` CHANGELOG V5 for the corresponding frontend work.

### Impact
- Affected requirements: Requirement 15 (new).
- Affected design: `users` blueprint table (new route) and Error Handling table (new exception row).
- Affected implementation: `app/exceptions.py`, `app/error_handlers.py`, `app/blueprints/users/schema.py`, `app/blueprints/users/service.py`, `app/blueprints/users/routes.py`, `tests/blueprints/users/__init__.py` (new), `tests/blueprints/users/test_routes.py` (new). Full suite (79 tests) passes.
- Affected tasks: new Task 21 (21.1-21.3); former Task 21 renumbered to Task 22; Task Dependency Graph waves 27-29 added.

## V7 - 2026-11-19
### Changes
- Added Requirement 16 (Card Assignment) to requirements.md: an authenticated User with `owner`/`member` Role can assign a Card to any User holding a BoardMembership on that Card's Board, or clear a Card's Assignee; a removed BoardMembership clears that User as Assignee from every Card on that Board.
- Added Requirement 17 (Notifications) to requirements.md: a Notification is created when a Comment is added to a Card (for its Assignee and prior commenters), when a Card is assigned, when a Board invitation is created, and — via a new periodic `flask scan-notifications` CLI job — at most once per calendar day for a Card that is overdue/due-today or Stale and has an Assignee; Users can list, count-unread, and mark-read only their own Notifications.
- Added Glossary terms `Assignee`, `Notification`, `Notification_Service`.
- Added design.md sections: "Card Assignment (Requirement 16)" (extends `UpdateCardSchema`/`card_service.update_card` with `assignee_id`, new `require_board_membership` helper in `app/authorization.py`) and "Notifications (Requirement 17)" (new `notifications` blueprint with 4 routes, event-driven generation from `comment_service.add_comment`/`card_service.update_card`/`membership_service.invite_member`, and the time-based `app/jobs/notification_scan.py` CLI job with its once-per-calendar-day dedupe rule).
- Added `cards.assignee_id` (nullable, `ON DELETE SET NULL`, indexed) and a new `notifications` table to Data Models, with `type` as `VARCHAR(20)` + `CHECK` (per `data-model.md` §3's growing-enum precedent) rather than a native `ENUM`.
- Added Correctness Properties 32-37 and two new exceptions (`InvalidAssigneeException` 400, `NotificationNotFoundException` 404) to the Error Handling table.
- This is a design-only version: requirements.md and design.md are updated; tasks.md and the database migration/implementation are deliberately not yet done, per explicit user request to stop at spec and design for this round.

### Reason
- Per user request: notify board members about activity relevant to them (comments, assignments, board invites, due/stale cards) rather than requiring them to keep re-checking every board. Card Assignment was added as a prerequisite, since the app had no "who is responsible for this card" concept yet (only board-membership Roles) and two of the requested Notification triggers depend on it.

### Impact
- Affected requirements: Requirement 16 (new), Requirement 17 (new).
- Affected design: "Card Assignment (Requirement 16)" and "Notifications (Requirement 17)" sections under Components and Interfaces; `cards` table and new `notifications` table under Data Models; Correctness Properties 32-37; Error Handling table (2 new rows); Testing Strategy ("Testing additions for Requirements 16 and 17").
- Affected implementation tasks: none yet — tasks.md intentionally not updated this round; no code, migration, or test changes made.

## V8 - 2026-11-21
### Changes
- Added Task 23 (Card Assignment, Requirement 16) to tasks.md: `InvalidAssigneeException`/`require_board_membership` helper (23.1), the `cards.assignee_id` column and migration (23.2), `UpdateCardSchema`/`card_service.update_card` `assignee_id` handling (23.3), the dump-only `assignee_id` field on `CardResponseSchema`/`CardSummarySchema` (23.4), `membership_service.remove_member`'s assignee-clearing extension (23.5), and optional property tests for Properties 32-34 (23.6-23.8).
- Added Task 24 (Notifications, Requirement 17) to tasks.md: the `notifications` table/model/migration (24.1), its response schema (24.2), `notification_service`'s list/unread-count/mark-read/mark-all-read CRUD (24.3), the event-driven `notify_*` functions wired into `comment_service.add_comment`/`card_service.update_card`/`membership_service.invite_member` (24.4), the `notifications` blueprint's four routes (24.5), the time-based `scan_due_and_stale_cards`/`flask scan-notifications` CLI job (24.6), and optional property/unit/integration tests for Properties 35-37 plus the scan-dedupe boundary, Notification survival on Card deletion, and membership-removal atomicity (24.7-24.12).
- Renumbered the former Task 22 ("Final checkpoint") to Task 25, now following the new Tasks 23-24.
- Updated the Task Dependency Graph with waves 30-38 covering Tasks 23-24's subtasks.
- No code, migration, or test changes made — this version only adds the implementation tasks; requirements.md and design.md are unchanged from V7.

### Reason
- Per user request, to generate the implementation task list for Requirements 16 (Card Assignment) and 17 (Notifications), whose requirements.md/design.md were added in V7 with tasks.md deliberately left un-updated at that time, per the user's own explicit request to stop at spec and design for that round.

### Impact
- Affected requirements: none (already added in V7).
- Affected design: none (already added in V7).
- Affected implementation tasks: new Task 23 (23.1-23.8), new Task 24 (24.1-24.12); former Task 22 renumbered to Task 25; Task Dependency Graph waves 30-38 added; Notes section updated with a pointer back to V7.

## V9 - 2026-11-21
### Changes
- Implemented Tasks 23.1-23.5 and 24.1-24.6 (every non-optional subtask of V8's Task 23/24) — Requirements 16 (Card Assignment) and 17 (Notifications) are now live code, not just spec/design/tasks. Per the user's explicit instruction, Tasks 23.6-23.8 and 24.7-24.12 (the optional property/unit/integration tests) were not implemented this round.
- Card Assignment (Requirement 16): `cards.assignee_id` (nullable, `ON DELETE SET NULL`, `idx_cards_assignee_id`) added to `app/models/card.py`; `InvalidAssigneeException` (`app/exceptions.py`, 400) and `require_board_membership` (`app/authorization.py`) added; `UpdateCardSchema` gained `assignee_id`; `card_service.update_card` validates and applies it, calling the new `notification_service.notify_card_assigned` when the assignment actually changes who is responsible; `CardResponseSchema` and `boards/schema.py`'s `CardSummarySchema` both gained a dump-only `assignee_id`; `membership_service.remove_member` now clears `assignee_id` on every Card it was set on, in the same transaction as the membership deletion.
- Notifications (Requirement 17): new `app/models/notification.py` (`notifications` table, `ck_notifications_type`, its 3 indexes); new `app/blueprints/notifications/` (schema/service/routes) implementing `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/<id>/read`, `PATCH /api/notifications/read-all`, registered under `/api` (not `/api/boards`); `notify_comment_added`/`notify_card_assigned`/`notify_board_invite` wired into `comment_service.add_comment`, `card_service.update_card`, and `membership_service.invite_member` respectively, each inserting its Notification row(s) inside the triggering write's own transaction; new `app/jobs/notification_scan.py` (`scan_due_and_stale_cards`, `_notify_once_per_day`) registered as the `flask scan-notifications` CLI command in `app/__init__.py`.
- Migration `b7f5f39d2bf0` ("add assignee_id to cards and create notifications table") generated via `flask db migrate` and applied to the dev database via `flask db upgrade`; hand-fixed to name the autogenerated `cards.assignee_id` foreign key (`fk_cards_assignee_id_users`) per `data-model.md`'s naming convention, since an unnamed constraint would have made `downgrade()` fail outright. The test database needs no separate migration run: `conftest.py` builds its schema directly from the SQLAlchemy models (`db.create_all()`).
- `apispec`-generated API documentation (`app/openapi.py`) was intentionally left unchanged: Requirement 14's OpenAPI scope (R14.1) names only the original 8 services and was never amended when Requirement 17 added the Notification_Service, so `/api/notifications...` is not part of this spec's documented OpenAPI surface.

### Reason
- Per user request: "run remaining tasks not include optional tasks" against this file's then-current state (V8's Task 23/24), i.e. implement every required subtask while skipping every task marked `[ ]*`.

### Impact
- Affected requirements: none (already added in V7).
- Affected design: none (already added in V7, V8).
- Affected implementation: `app/models/card.py`, `app/models/notification.py` (new), `app/models/__init__.py`, `app/exceptions.py`, `app/error_handlers.py`, `app/authorization.py`, `app/blueprints/cards/schema.py`, `app/blueprints/cards/service.py`, `app/blueprints/boards/schema.py`, `app/blueprints/memberships/service.py`, `app/blueprints/comments/service.py`, `app/blueprints/notifications/` (new: `__init__.py`, `schema.py`, `service.py`, `routes.py`), `app/jobs/` (new: `__init__.py`, `notification_scan.py`), `app/__init__.py`, `migrations/versions/b7f5f39d2bf0_*.py` (new). Full suite (88 tests, pre-existing — no new tests added this round) passes; new behavior smoke-tested directly against the app factory (not committed as a test file): non-member assignment rejected, assignment/comment/invite Notifications created for the right audience exactly once (no duplicates on no-op reassignment or repeated daily scans), membership removal clears `assignee_id`, and Notification read-state operations are correctly scoped per-user.
- Affected tasks: Tasks 23.1-23.5 and 24.1-24.6 marked complete in tasks.md; Task 25 (final checkpoint) updated with this round's verification; Tasks 23.6-23.8/24.7-24.12 (optional tests) remain unchecked.

## V10 - 2026-11-23
### Changes
- Added Requirement 18 (Global Search) to requirements.md: an authenticated User can search their own Boards/Columns/Cards/Comments by a 1-100 character query, matched case-insensitively against each resource's own name/title/text field, restricted to Boards the requesting User holds a BoardMembership on, capped at 20 results per resource type.
- Added Glossary term `Search_Service`; updated Requirement 14.1's enumerated service list to include `Notification_Service` (a pre-existing omission from V7) and the new `Search_Service`.
- Added design.md section "`search` blueprint — Search_Service (Requirement 18)": `search_service.search` joins each resource query against `board_memberships` before the `ilike` text match (never fetch-then-filter), `SearchQuerySchema`/`*SearchResultSchema` family, and a scaling note on deferring a `pg_trgm` trigram index until it's actually needed.
- Added Correctness Property 38 (search authorization scoping); added `R18.7` to the `ValidationError` row of the Error Handling table; corrected the Testing Strategy's property count (it already undercounted at "31" when there were 37; now 38).
- Added Task 26 (Global Search) to tasks.md: `SearchQuerySchema`/`*SearchResultSchema` (26.1), `search_service.search` (26.2), the `search` blueprint's route plus its OpenAPI registration (26.3), and optional property/integration tests for Property 38, validation/limit bounds, and matched-field scoping (26.4-26.6); renumbered the former Task-22-era "Final checkpoint" pattern by adding a new Task 27 checkpoint after it. Updated the Task Dependency Graph with waves 39-43.
- No code, migration, or test changes made — this version adds requirements.md, design.md, and tasks.md content only.

### Reason
- Per user request: a Trello-style left sidebar needed a way to search across boards, columns, cards, and comments, with each result showing where it was found — the user asked for requirements and design for both the sidebar (frontend-only) and this search feature (frontend + backend) before any code, then separately asked for tasks.md to be brought in line, which this entry also covers in one combined round since no implementation happened between the two requests.

### Impact
- Affected requirements: Requirement 18 (new); Requirement 14.1 text corrected to list `Notification_Service`/`Search_Service`.
- Affected design: new "`search` blueprint" section under Components and Interfaces; Correctness Property 38; Error Handling table (`ValidationError` row); Testing Strategy property count.
- Affected implementation tasks: new Task 26 (26.1-26.6), new Task 27 (checkpoint); Task Dependency Graph waves 39-43.

## V11 - 2026-11-23
### Changes
- Implemented Task 26.1-26.3 (Global Search, Requirement 18) as real code: new `app/blueprints/search/` (`schema.py`, `service.py`, `routes.py`), registered on the app factory (`app/__init__.py`) under `/api` (so it resolves to `GET /api/search`, same convention as `notifications`), and registered with `app/openapi.py` (`SearchResultSchema` added to `_SCHEMAS`, the `search` view added to `_VIEWS`) so `/api/openapi.json` documents it.
- `search_service.search` adds one small correctness detail beyond the design's own pseudocode: `_ilike_pattern` escapes `%`/`_`/`\` in the User's query before building the `ilike` pattern (via SQLAlchemy's `ilike(..., escape="\\")`), so a literal `%` or `_` typed by the User is matched as that literal character rather than treated as a SQL wildcard.
- Added `tests/blueprints/search/test_routes.py` (8 integration tests, not Hypothesis property tests): location-context shape for all four result types, case-insensitive matching, cross-Board authorization scoping (Property 38, partially), the Card title/description matched-field boundary (R18.8, partially), and the three validation-error cases (missing/whitespace-only/over-length query) plus the 401 case. The full Hypothesis-based Properties 38 and the result-count-limit/ordering and Attachment-filename halves of Tasks 26.4-26.6 remain optional/unchecked, per this round's focus on getting the feature working end-to-end rather than exhaustive property coverage.
- Marked Tasks 26.1-26.3 and 27 complete in tasks.md, with resolution notes; Tasks 26.4-26.6 annotated with which half of each is now covered by the new integration tests.

### Reason
- Per user request, to continue from V10's spec/task-list-only round into real, working code for Global Search (paired with the frontend's Sidebar and Search implementation in the same round, per `task-management-frontend` CHANGELOG V10).

### Impact
- Affected requirements: none (already added in V10).
- Affected design: none (already added in V10).
- Affected implementation: `app/blueprints/search/__init__.py` (new, empty), `app/blueprints/search/schema.py` (new), `app/blueprints/search/service.py` (new), `app/blueprints/search/routes.py` (new), `app/__init__.py`, `app/openapi.py`, `tests/blueprints/search/test_routes.py` (new, 8 tests). Full suite (96 tests: the pre-existing 88 plus these 8) passes; `/api/search` confirmed live against the app factory and documented at `/api/openapi.json`.
- Affected tasks: Tasks 26.1-26.3 and 27 marked complete; Tasks 26.4-26.6 annotated (partially covered, remaining halves still optional/unchecked).

## V12 - 2026-11-23
### Changes
- Added Requirements 9.10-9.12 to Requirement 9 (Label Management and Assignment) in requirements.md: a "list a Board's Labels" read endpoint, and a rename/recolor endpoint for an existing Label, with its own validation-error criterion; extended 9.8's forbidden-for-viewer list to include "rename".
- Added `GET /api/boards/<board_id>/labels` (list, `viewer` minimum) and `PATCH /api/boards/<board_id>/labels/<label_id>` (rename/recolor, `member` minimum) to the `labels` blueprint's design.md table, plus a short note on why `update_label` is a full-replace (both `name` and `color` together) rather than a partial patch; extended the `ValidationError`/`LabelNotFoundException` Error Handling rows to cite R9.12/R9.11.
- Implemented both endpoints: `UpdateLabelSchema` (reuses `CreateLabelSchema`'s validators), `label_service.list_labels`/`update_label`, the two new routes, registered on the app factory (already under the existing `labels_bp`) and with `app/openapi.py`. New `tests/blueprints/labels/test_routes.py` (8 integration tests).
- No tasks.md round was skipped this time: Task 15.6 (new) was added and marked complete in the same pass as the code, since this entire round — spec, design, tasks, and implementation — happened together per the user's direct build request (no separate spec-only round was asked for, unlike Requirement 18's V10/V11 split).
- Fixed a pytest collection bug this surfaced: `tests/blueprints/search/` (added in V11) and the new `tests/blueprints/labels/` both lacked an `__init__.py` — every other `tests/blueprints/*/` package has one — so once both existed, their same-named `test_routes.py` modules collided under pytest's rootdir-relative import. Added the missing `__init__.py` to both.

### Reason
- Per user request: label a card from within the Card Detail View (not a separate board-level screen), with an interactive Trello-style picker (search, toggle, pencil-to-edit, create) — which needs the backend to expose every Board Label on demand (not just ones a given browser session already knows about) and a way to edit an existing Label's name/color, neither of which existed before this round.

### Impact
- Affected requirements: Requirement 9.10, 9.11, 9.12 (new); 9.8 text extended to include "rename".
- Affected design: `labels` blueprint table (2 new rows + a note); Error Handling table (`ValidationError`/`LabelNotFoundException` rows).
- Affected implementation: `app/blueprints/labels/schema.py`, `app/blueprints/labels/service.py`, `app/blueprints/labels/routes.py`, `app/openapi.py`, `tests/blueprints/labels/test_routes.py` (new), `tests/blueprints/search/__init__.py` (new), `tests/blueprints/labels/__init__.py` (new). Full suite (104 tests) passes.
- Affected tasks: new Task 15.6, marked complete with a resolution note.

## V13 - 2026-11-23
### Changes
- Added Requirement 3.10 to Requirement 3 (Board Management) in requirements.md: the Board-detail response's nested Card summary (R3.3) now additionally includes `due_date` and `assignee_id` — the frontend's board-view filter feature needs both available without a per-Card fetch, and `assignee_id` was already exposed by `CardSummarySchema` for Requirement 16 but `due_date` was not.
- Added Requirement 19 (Due Date Reminder) to requirements.md: an `owner`/`member` User can set a Card's Reminder_Lead_Time to a preset or custom whole number of days (1-90) before its `due_date`; setting one without a `due_date` is a validation error; clearing `due_date` always clears the Reminder_Lead_Time too, even if the same request doesn't mention it; and a new time-based `card_due_reminder` Notification fires at most once per calendar day for the Card's Assignee while today falls inside the lead-time window, strictly before `due_date` itself (where the existing `card_due_soon`, R17.4, takes over). Added the `Reminder_Lead_Time` Glossary term and extended the `Notification` Glossary term's trigger list.
- Added design.md: `cards.reminder_lead_time_days INTEGER NULL CHECK (reminder_lead_time_days > 0 AND reminder_lead_time_days <= 90)` to the `cards` Data Model table, with a note on why the due-date-dependency rule is enforced in the service layer rather than a cross-column `CHECK`; `card_service.update_card`'s two-step cross-field rule (force-null on cleared `due_date`, then validate bounds + due-date-presence) under the `cards` blueprint table; a new `card_due_reminder` scan loop (its own `Card.query` pass, disjoint from `card_due_soon`'s via a `due_date > today` filter) under "Notifications" → "Time-based generation"; `card_due_reminder` added to `ck_notifications_type`; `CardResponseSchema`/`CardSummarySchema` gain `reminder_lead_time_days`; new Correctness Property 39 (Reminder Lead Time never set without a due date); `ValidationError` Error Handling row and Testing Strategy both updated.
- This is a design-only version, mirroring the Requirement 18 (Global Search) V10/V11 split and Requirement 20/21 (`task-management-frontend` V7/V8) split: requirements.md and design.md are updated; tasks.md and the actual migration/model/schema/service/job code are deliberately not yet written, per the user's explicit request to revise the spec and design first.
- Paired with `task-management-frontend` CHANGELOG V17 in the same round: that spec's new Board Filtering requirement is what R3.10 exists to support, and its new Due Date Reminder requirement is the UI for this round's R19.

### Reason
- Per user request: as a board member, be able to filter a board's cards by member (including "no member" and "assigned to me"), due date (including overdue), and label; and set a due-date reminder from a dropdown (1 day before, 2 days before, 1 week before, or a custom lead time) — asked to revise the spec and design for both features before any implementation.

### Impact
- Affected requirements: Requirement 3.10 (new); Requirement 19 (new); `Reminder_Lead_Time` Glossary term (new); `Notification` Glossary term (text extended).
- Affected design: `boards` blueprint table (R3.3 row note); `cards` blueprint table (new note + updated PATCH description); `cards` Data Model table (new column); `notifications` Data Model table (`card_id` note, `ck_notifications_type`); "Notifications" → "Time-based generation" (new scan loop); Correctness Property 39 (new); Error Handling table (`ValidationError` row); Testing Strategy (property count, new "Testing additions for Requirement 19" subsection).
- Affected implementation: none yet — no migration, model, schema, service, job, or test code was written this round.
- Affected tasks: none yet — tasks.md intentionally not updated this round, per the user's explicit request to stop at spec and design.

## V14 - 2026-11-24
### Changes
- Implemented the `due_date` half of Requirement 3.10 (added design-only in V13): `CardSummarySchema` (`app/blueprints/boards/schema.py`) now declares a dump-only `due_date` field, so `GET /api/boards/<board_id>`'s nested Card summaries include it (the `assignee_id` half of R3.10 was already implemented in V9/Task 23.4, before R3.10 itself was written). No `board_service.get_board` change was needed — `due_date` is already a real `Card` column the ORM object carries, unlike `is_stale`/`label_ids`/`comment_count`, which are computed.
- Added tasks.md Task 28 (`due_date` on `CardSummarySchema`, subtask 28.1 done, optional property test 28.2 left unchecked) and a placeholder Task 29 (Due Date Reminder, Requirement 19 — not started).
- Extended `tests/blueprints/boards/test_routes.py::test_get_board_returns_nested_version_staleness_label_and_comment_fields` to create its Card with a `due_date` and assert it round-trips through the Board-detail response.

### Reason
- Per user request: show a Card's due date on its Board-view card entry (`CardItem.tsx`), paired with `task-management-frontend` CHANGELOG V18 which renders it. The frontend can't render a field the Board-detail response doesn't return, so this backend gap (flagged as a "Pending dependency" in `task-management-frontend` design.md since V17) had to close first.

### Impact
- Affected requirements: none (Requirement 3.10 already existed from V13; this version implements it).
- Affected design: none (design.md's `boards` blueprint table row already anticipated this in V13).
- Affected implementation: `app/blueprints/boards/schema.py`, `tests/blueprints/boards/test_routes.py`. Full suite (104 tests) passes.
- Affected tasks: Task 28 (new, subtask 28.1 complete); Task 29 (new, not started).

## V15 - 2026-11-27
### Changes
- Added Requirement 20 (Board Analytics) to requirements.md: any Board member can request per-Column Card counts, a "Cards completed This_Week" count, and a per-member activity breakdown (Cards created, Cards most recently updated/moved, and Comments authored, each during This_Week); an `owner`/`member` User can designate, or clear, a Board's Done_Column, with at most one Done_Column per Board at a time.
- Added Glossary terms `Analytics_Service`, `Done_Column`, `This_Week` (the last defined as a rolling 168-hour window, not a calendar week, to avoid timezone ambiguity and stay consistent with Requirement 13's own elapsed-hours convention for `Stale`).
- Updated Requirement 14.1's enumerated OpenAPI service list to include `Analytics_Service`, following the same correction V10 made for `Search_Service`.
- Added the "`analytics` blueprint — Analytics_Service (Requirement 20)" design.md section: `GET /api/boards/<board_id>/analytics` (`viewer`) plus a board-level `/done-column` singleton resource (`PATCH`/`DELETE`, `member`) for designating/clearing the Done_Column — a dedicated sub-resource rather than a field on the existing Column-rename endpoint, the same reasoning Column reorder (R6.1) already used for its own `/position` sub-resource. Added `columns.is_done_column` (`BOOLEAN NOT NULL DEFAULT false`) to the Data Models section, backed by a `uq_columns_board_id_done_column` partial unique index enforcing the one-Done-Column-per-Board invariant at the database layer. Added Correctness Properties 40 (Done-Column singleton invariant) and 41 (Analytics aggregation accuracy); extended the `NotBoardMemberException`/`InsufficientRoleException`/`BoardNotFoundException`/`ColumnNotFoundException` Error Handling rows with their R20 citations (no new exception types needed); added a "Testing additions for Requirement 20" subsection and corrected the property count (39 to 41). Also added the `search/` blueprint's folder to the Architecture section's blueprint-structure tree and its dependency note — a pre-existing omission from V10/V11, noticed while adding `analytics/` alongside it.
- This is a requirements.md + design.md round, per explicit user request: tasks.md and all implementation are deliberately not yet touched.

### Reason
- Per user request, to spec a new `GET /api/boards/<id>/analytics` endpoint (total cards per column, cards completed this week, member activity, computed via SQLAlchemy joins in the service layer), then to carry that into a matching design.md section in a follow-up request. Two open design questions were resolved with the user before drafting the requirement: (1) this app had no "completed" concept on a Card, so a new `Column.is_done_column` flag was chosen over an implicit "last column on the board" rule — `data-model.md` already names `is_done_column` as its own worked example for a BOOLEAN column, so this was anticipated rather than novel; (2) "member activity" was scoped to Cards created/updated and Comments authored, using the same This_Week window as the completed-cards stat, rather than an all-time count or a comments-only count.

### Impact
- Affected requirements: Requirement 20 (new); Requirement 14.1 text extended to list `Analytics_Service`.
- Affected design: new "`analytics` blueprint" section under Components and Interfaces; `columns` Data Model table (new column + partial unique index) and its ER diagram entry; Correctness Properties 40-41; Error Handling table (4 rows extended); Testing Strategy (property count, new "Testing additions for Requirement 20" subsection); Architecture's blueprint-structure tree and dependency note (added both `search/` and `analytics/`).
- Affected implementation: none.
- Affected tasks: none yet — tasks.md intentionally not updated this round.
