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
- Per user request: a persistent left sidebar needed a way to search across boards, columns, cards, and comments, with each result showing where it was found — the user asked for requirements and design for both the sidebar (frontend-only) and this search feature (frontend + backend) before any code, then separately asked for tasks.md to be brought in line, which this entry also covers in one combined round since no implementation happened between the two requests.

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
- Per user request: label a card from within the Card Detail View (not a separate board-level screen), with an interactive Label picker (search, toggle, pencil-to-edit, create) — which needs the backend to expose every Board Label on demand (not just ones a given browser session already knows about) and a way to edit an existing Label's name/color, neither of which existed before this round.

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

## V16 - 2026-11-27
### Changes
- Added Task 30 (Board Analytics, Requirement 20) to tasks.md: the `columns.is_done_column` column and its partial unique index migration (30.1), `BoardAnalyticsResponseSchema`/`ColumnCardCountSchema`/`MemberActivitySchema` (30.2), `analytics_service.get_board_analytics` (30.3), `analytics_service.set_done_column`/`clear_done_column` (30.4), the `analytics` blueprint's three routes plus its OpenAPI registration (30.5), and optional property/unit tests for Properties 40-41 and the no-Done_Column and Done_Column-reassignment boundary cases (30.6-30.9).
- Added Task 31 (checkpoint) after Task 30, following the same "implementation tasks, then a checkpoint" shape as every other blueprint section.
- Added waves 44-50 to the Task Dependency Graph for Task 30's subtasks and Task 31; noted in the Notes section that Tasks 28-29 remain absent from the graph (pre-existing gap from before this round) rather than backfilling them.
- No code, migration, or test changes made — this version only adds the implementation task list; requirements.md and design.md are unchanged from V15.

### Reason
- Per user request, to generate the implementation task breakdown for Requirement 20 (Board Analytics), whose requirements.md and design.md were added in V15's two steps with tasks.md deliberately left for a separate request, the same split Requirements 16-17 (Card Assignment/Notifications) used across CHANGELOG V7-V8.

### Impact
- Affected requirements: none (already added in V15).
- Affected design: none (already added in V15).
- Affected implementation tasks: new Task 30 (30.1-30.9), new Task 31 (checkpoint); Task Dependency Graph waves 44-50; Notes section updated.

## V17 - 2026-11-27
### Changes
- Implemented Task 30.1-30.5 (every non-optional subtask of V16's Task 30) as real code — Requirement 20 (Board Analytics) is now live: `columns.is_done_column` (`BOOLEAN NOT NULL DEFAULT false`, `app/models/column.py`) backed by the `uq_columns_board_id_done_column` partial unique index; new `app/blueprints/analytics/` (`schema.py`: `BoardAnalyticsResponseSchema`/`ColumnCardCountSchema`/`MemberActivitySchema`/`SetDoneColumnSchema`; `service.py`: `get_board_analytics`/`set_done_column`/`clear_done_column`; `routes.py`: `GET /api/boards/<board_id>/analytics`, `PATCH`/`DELETE /api/boards/<board_id>/done-column`), registered on the app factory (`app/__init__.py`) and with `app/openapi.py`. Also added a dump-only `is_done_column` field to the existing `columns` blueprint's `ColumnResponseSchema`, so the done-column endpoints' responses show the designation's effect.
- Migration `1f898b21a483` ("add is_done_column to columns") generated by hand (following the `b7f5f39d2bf0` revision's template) and applied to the dev database via `flask db upgrade`; verified via `psql`'s `\d columns`. The test database needs no separate migration run — `conftest.py` builds its schema directly from the SQLAlchemy models (`db.create_all()`).
- One correctness fix made during implementation, not a behavior change: `set_done_column` resolves its target Column *before* calling `require_role`, matching Requirement 12.2's "not-found before authorization" ordering every other mutating service already follows. design.md's own pseudocode for this function had briefly shown the opposite order (a documentation inconsistency with its surrounding prose, which already said "resolves... first"); corrected there too in the same round.
- New `tests/blueprints/analytics/test_routes.py` (14 integration tests, not Hypothesis property tests): per-column card counts; the completed-this-week window and its no-Done_Column (Task 30.8) and reassignment (Task 30.9) boundary cases; member-activity scoping, including the all-zero-member and outside-the-window cases, and the created-vs-updated distinction; forbidden/not-found/unauthenticated cases for `GET .../analytics`; and the done-column set/clear endpoints' success, role, not-found, and no-op cases. Marked Tasks 30.1-30.5, 30.8-30.9, and 31 complete in tasks.md, with resolution notes; Tasks 30.6-30.7 (the full Hypothesis property tests for Properties 40-41) remain optional/unchecked, annotated with which plain integration tests already partially cover them — the same "partial coverage" pattern Requirement 18's V11 used for Search.

### Reason
- Per user request, to implement Task 30 (Board Analytics), whose requirements.md, design.md, and tasks.md were added across V15-V16.

### Impact
- Affected requirements: none (already added in V15).
- Affected design: one pseudocode ordering fix in the `analytics` blueprint section (not a behavior or API change).
- Affected implementation: `app/models/column.py`, `app/blueprints/analytics/__init__.py` (new), `app/blueprints/analytics/schema.py` (new), `app/blueprints/analytics/service.py` (new), `app/blueprints/analytics/routes.py` (new), `app/blueprints/columns/schema.py`, `app/__init__.py`, `app/openapi.py`, `migrations/versions/1f898b21a483_*.py` (new), `tests/blueprints/analytics/__init__.py` (new), `tests/blueprints/analytics/test_routes.py` (new, 14 tests). Full suite (118 tests) passes; `/api/boards/<board_id>/analytics` and `/api/boards/<board_id>/done-column` confirmed live and documented at `/api/openapi.json`; migration applied to the dev database.
- Affected tasks: Tasks 30.1-30.5, 30.8-30.9, and 31 marked complete; Tasks 30.6-30.7 annotated (partially covered, remaining Hypothesis halves still optional/unchecked).

## V18 - 2026-11-27
### Changes
- Added Requirement 21 (User Profile Management) to requirements.md: an authenticated User can read their own profile (`id`/`email`/`name`, no password) and update their `name` and `email` together (a full-replace update, same convention as Board/Label rename); a duplicate email (case-insensitive, excluding the User's own current email) is a conflict error; this endpoint never changes the stored password, regardless of what the request body contains.
- Added the "Profile (R21)" subsection to design.md's "`users` blueprint — Auth_Service" section (heading now cites Requirements 1, 2, 15, 21): `GET`/`PATCH /api/users/me`, served by a new `profile_bp` Blueprint object registered at `url_prefix="/api/users"` alongside the existing `users_bp` (`/api/auth`) in the same `app/blueprints/users/` directory — one Blueprint registration has exactly one prefix, so the brief's two different path roots (`/api/auth/...`, `/api/users/...`) for the same `Auth_Service` concept need two Blueprint objects, not two feature directories; `get_profile`/`update_profile` added to the existing `service.py` next to `register_user`/`login_user`/`change_password`. Extended the `ValidationError` and `EmailAlreadyRegisteredException` Error Handling rows with their R21 citations (no new exception type needed); added a "Testing additions for Requirement 21" subsection (unit tests only, no new Correctness Property — the same category as Requirement 15). Updated the Architecture blueprint-structure tree's `users/` comment and the Data Models section needed no change (no new column).
- Added Task 32 (User Profile) to tasks.md: `UpdateProfileSchema`/`get_profile`/`update_profile` (32.1), the `profile_bp` routes plus OpenAPI registration (32.2), and route tests (32.3); added Task 33 (checkpoint). Added waves 51-54 to the Task Dependency Graph; added a Notes bullet.
- This is a requirements.md + design.md + tasks.md round, all three together (the same single-round shape Requirement 15 used, per the user's explicit request to update the spec before any implementation). No code, migration, or test changes made.

### Reason
- Per user request, following an audit against the original project brief that found `GET`/`PATCH /api/users/me` (profile read/update, with password change explicitly excluded) was entirely missing from the API — no route, schema, or service function existed for it anywhere in the codebase. The user asked to update the spec for this endpoint first, stopping before implementation so the spec itself can be reviewed before any code is written.

### Impact
- Affected requirements: Requirement 21 (new).
- Affected design: `users` blueprint section (new "Profile (R21)" subsection, heading requirement list extended); Error Handling table (`ValidationError`/`EmailAlreadyRegisteredException` rows extended); Testing Strategy (new "Testing additions for Requirement 21" subsection); Architecture blueprint-structure tree (`users/` comment updated).
- Affected implementation: none yet — no code, migration, or test changes made this round.
- Affected tasks: new Task 32 (32.1-32.3), new Task 33 (checkpoint); Task Dependency Graph waves 51-54; Notes section updated.

## V19 - 2026-11-27
### Changes
- Added Acceptance Criteria 17.12 and 17.13 to the existing Requirement 17 (Notifications) in requirements.md: `GET /api/notifications` now accepts optional `page`/`per_page` query parameters (default `page=1`, `per_page=20`, max `per_page=100`), returning pagination metadata (`page`, `per_page`, `total`, `total_pages`) alongside the page of Notifications; an invalid `page`/`per_page` is a validation error.
- Added a "Pagination (R17.12, R17.13, added this round)" paragraph to design.md's "Notifications (Requirement 17)" section: a new `NotificationListQuerySchema`; `list_notifications(user, page, per_page)` replacing its previous no-argument signature; the route now returns `{"items": [...], "pagination": {...}}` as `data` instead of a bare array — the first endpoint in this spec to actually implement the generic `items`/`pagination` envelope `backend.md` Section 3 already documented but no endpoint had used until now. Extended the `ValidationError` Error Handling row with the R17.13 citation; added a pagination-boundary unit-test note to the existing "Testing additions for Requirements 16 and 17" subsection.
- Added Task 34 (Notification List Pagination) to tasks.md: the query schema and service update (34.1), the route/OpenAPI update (34.2), and route tests (34.3); added Task 35 (checkpoint). Added waves 55-58 to the Task Dependency Graph; added a Notes bullet explaining why this is a new task number rather than a new subtask under the already-completed Task 24.
- This is a requirements.md + design.md + tasks.md round, all three together, per the user's explicit request to update the spec before any implementation. No code or test changes made — `GET /api/notifications` still returns a bare array in the running code until Task 34 is implemented.

### Reason
- Per user request, following the same project-brief audit that surfaced Requirement 21 (V18): the original brief asked for `GET /api/notifications` to "return paginated notifications for the current user using `page` and `per_page` query parameters," but neither the requirement nor the implementation ever defined any pagination behavior for this endpoint — it has always returned every Notification in one unpaginated array. The user asked to close this gap in the spec first, stopping before implementation.

### Impact
- Affected requirements: Requirement 17's Acceptance Criteria 17.12, 17.13 (new).
- Affected design: "Notifications (Requirement 17)" section (new "Pagination" paragraph, route table row updated); Error Handling table (`ValidationError` row extended); Testing Strategy ("Testing additions for Requirements 16 and 17" subsection extended).
- Affected implementation: none yet — no code, migration, or test changes made this round; the live `GET /api/notifications` endpoint is unchanged and still unpaginated.
- Affected tasks: new Task 34 (34.1-34.3), new Task 35 (checkpoint); Task Dependency Graph waves 55-58; Notes section updated.

## V20 - 2026-11-27
### Changes
- Added Requirement 22 (My Tasks Listing) to requirements.md: an authenticated User can request every Card, across every Board they're a member of, whose Assignee is that User, ordered by `due_date` ascending with nulls last, returning an empty list rather than an error when they have none.
- Added the "My Tasks Listing (Requirement 22)" design.md section: `GET /api/cards/mine`, served by a second `Blueprint` object (`my_cards_bp`) registered at `url_prefix="/api/cards"` alongside the existing `cards_bp` (`/api/boards`) in the same `app/blueprints/cards/` directory — the same one-feature-directory-two-Blueprint-objects pattern `profile_bp` (R21) introduced inside `users/`, needed here because Cards are otherwise always nested under a Board/Column path and "my Cards across every Board" has no single parent to nest under. `card_service.list_my_cards(user)` queries `Card`→`Column`→`Board` filtered to `Card.assignee_id == user.id`; a new `MyTaskCardSchema` extends `CardSummarySchema` with `board_id`/`board_name`. Updated the Architecture blueprint-structure tree's `cards/` comment; added a "Testing additions for Requirement 22" Testing Strategy subsection (unit/integration tests, no new Correctness Property, same category as Global Search's R18).
- Added Task 36 (My Tasks Listing) to tasks.md: the schema (36.1), the service function (36.2), the route/blueprint/OpenAPI registration (36.3), and route tests (36.4); added Task 37 (checkpoint). Added waves 59-63 to the Task Dependency Graph; added a Notes bullet.
- This is a requirements.md + design.md + tasks.md round, all three together, per the user's explicit request to update the spec before any implementation. No code or test changes made.

### Reason
- Per user request, following the same project-brief audit that surfaced Requirements 21 (V18) and 17.12-17.13 (V19): the original brief asked for a frontend `/my-tasks` page backed by `GET /api/cards?assignee=me`, but no such backend endpoint exists in this codebase's actual architecture — every Card route is nested under a Board/Column path, and there was no cross-Board "my assigned Cards" query anywhere. Paired with `task-management-frontend`'s own spec update for the `/my-tasks` page in the same round. The user asked to close this gap in the spec first, stopping before implementation.

### Impact
- Affected requirements: Requirement 22 (new).
- Affected design: new "My Tasks Listing (Requirement 22)" section under Components and Interfaces; Architecture blueprint-structure tree (`cards/` comment updated); Testing Strategy (new "Testing additions for Requirement 22" subsection).
- Affected implementation: none yet — no code, migration, or test changes made this round.
- Affected tasks: new Task 36 (36.1-36.4), new Task 37 (checkpoint); Task Dependency Graph waves 59-63; Notes section updated.

## V22 - 2026-11-27
### Changes
- Implemented Tasks 32-37 (every subtask of V18-V20's Tasks 32/34/36) as real code — Requirement 21 (User Profile), Requirements 17.12-17.13 (Notification List Pagination), and Requirement 22 (My Tasks Listing) are now live endpoints, not just spec/design/tasks.
- User Profile (Requirement 21): `UpdateProfileSchema` and `get_profile`/`update_profile` added to `app/blueprints/users/schema.py`/`service.py`; new `profile_bp` Blueprint (`GET`/`PATCH /api/users/me`) in `app/blueprints/users/routes.py`, registered in `app/__init__.py` at `url_prefix="/api/users"` and documented in `app/openapi.py`.
- Notification List Pagination (R17.12-17.13): `NotificationListQuerySchema` added to `app/blueprints/notifications/schema.py`; `list_notifications` in `service.py` now takes `page`/`per_page` and returns `(items, total)`; the `GET /api/notifications` route now returns `{"items": [...], "pagination": {...}}`.
- My Tasks Listing (Requirement 22): `MyTaskCardSchema` (extends `boards/schema.py`'s `CardSummarySchema`) added to `app/blueprints/cards/schema.py`; `card_service.list_my_cards` added; new `my_cards_bp` Blueprint (`GET /api/cards/mine`) in `app/blueprints/cards/routes.py`, registered in `app/__init__.py` at `url_prefix="/api/cards"` and documented in `app/openapi.py`.
- New test files: `tests/blueprints/notifications/` (new, 7 tests) and `tests/blueprints/cards/` (new, 5 tests) — neither blueprint had route tests before this round; `tests/blueprints/users/test_routes.py` gained 9 profile tests.
- One bug found and fixed during implementation, not a design change: `GET /api/notifications`'s route docstring originally described its new `{"items": ..., "pagination": ...}` response shape with literal `"key":` pairs in the YAML `description` field, which broke `apispec`'s YAML parsing of every route docstring (`mapping values are not allowed here`) the moment the app's OpenAPI spec was built — caught by building `app.openapi.spec` directly (not by the test suite, which never exercises `app.openapi` at app-factory-construction time the way `/api/openapi.json`'s own route does on first request). Reworded to prose with no embedded `: ` pairs.

### Reason
- Per user request, to implement Tasks 32-37, whose requirements.md/design.md/tasks.md were added across V18-V20.

### Impact
- Affected requirements: none (already added in V18-V20).
- Affected design: none (already added in V18-V20).
- Affected implementation: `app/blueprints/users/schema.py`, `app/blueprints/users/service.py`, `app/blueprints/users/routes.py`, `app/blueprints/notifications/schema.py`, `app/blueprints/notifications/service.py`, `app/blueprints/notifications/routes.py`, `app/blueprints/cards/schema.py`, `app/blueprints/cards/service.py`, `app/blueprints/cards/routes.py`, `app/__init__.py`, `app/openapi.py`, `tests/blueprints/users/test_routes.py`, `tests/blueprints/notifications/` (new), `tests/blueprints/cards/` (new). Full suite (139 tests: the pre-existing 118 plus 21 new) passes; `/api/users/me`, `/api/cards/mine`, and the updated `/api/notifications` confirmed live and documented at `/api/openapi.json`. No migration needed — none of these three additions add a database column.
- Affected tasks: Tasks 32.1-32.3, 33, 34.1-34.3, 35, 36.1-36.4, and 37 all marked complete in tasks.md, each with a resolution note.

## V23 - 2026-11-30
### Changes
- Renamed `cards.position` to `cards.order` and changed its type from `NUMERIC` to `FLOAT` (`app/models/card.py`); renamed the dependent check constraint (`ck_cards_position_non_negative` → `ck_cards_order_non_negative`) and composite index (`idx_cards_column_id_position` → `idx_cards_column_id_order`). Added `cards.deleted_at` (`TIMESTAMPTZ NULL`) per `data-model.md` §2's soft-deletion column rule — this is VIOLATIONS.md's previously-open item, addressed at the schema/read level (see Reason below for what it does *not* yet cover).
- Migration `51f090a91652` (`rename cards position to order as float, add deleted_at`): hand-corrected from Alembic's autogenerated add/drop pair into a real `ALTER COLUMN ... RENAME` + type change, so existing `cards.position` values carry over into `cards.order` instead of being dropped and recreated `NOT NULL` with no backfill. Upgrade and downgrade both verified against `revotask_dev`.
- `card_service`/`board_service` updated throughout: every `Card.position` reference (bisection arithmetic in `create_card`/`move_card`/`_compute_reordered_position` → `_compute_reordered_order`, the `ORDER BY` clauses in `move_card`'s sibling lock and `board_service.get_board`) renamed to `Card.order`, with arithmetic switched from `Decimal` to `float` to match the new column type. Added `Card.deleted_at.is_(None)` filters to every Card read path: `create_card`'s max-order lookup, `_get_card_or_404`, `_get_card_by_board_or_404` (used by `move_card`), `move_card`'s locked-siblings query, `list_my_cards`, and `board_service.get_board`'s cards query.
- `CardResponseSchema.position`/`CardSummarySchema.position` (`cards/schema.py`, `boards/schema.py`) renamed to `order`, changed from `fields.Decimal(as_string=True)` to `fields.Float` — the `position`/`order` JSON key and its string/number encoding both changed for every endpoint that serializes a Card (`GET`/`PATCH`/`POST .../cards/...`, `PATCH .../cards/<id>/move`, the Board-detail nested Cards, and `GET /api/cards/mine`).
- `BoardColumn.position` (the `columns` blueprint, a separate model/field) was deliberately left untouched — out of scope for this change.
- Updated design.md's `cards` Data Model table/constraints/indexes, the "Position-based ordering and optimistic locking" section, and Properties 9/16/18/19/20 to say `order` (not `position`) for Cards, and noted inline that `cards.order`'s `FLOAT` type is a deliberate, requested deviation from `data-model.md` §3's "`NUMERIC`/`DECIMAL`, not `INTEGER`" wording.
- Updated every test that constructed a `Card(..., position=...)` or asserted `card.position` (`tests/blueprints/{boards,comments,search,analytics}/*`) to use `order`. Full suite (145 tests) passes.

### Reason
- Per user request, to close the type/naming half of VIOLATIONS.md's open item ("Card currently has neither `archived_at` nor `deleted_at`") and to rename `position` to `order` as a `FLOAT` across the `cards`/`boards` blueprints. The user explicitly confirmed `FLOAT` over `NUMERIC`/`DECIMAL` (accepting the precision tradeoff against `data-model.md` §3's own recommendation) and confirmed the rename is scoped to `Card` only, not `BoardColumn.position`.
- **Not fully resolved**: `card_service.delete_card` still hard-deletes (`db.session.delete`) — nothing in this round ever sets `cards.deleted_at`. The column and every read-side filter exist, but no code path performs a soft delete yet, so in the running application `deleted_at` is always `NULL`. Separately, VIOLATIONS.md's own "Violation found" text reads data-model.md's "Required Columns" rationale as implying `archived_at` (a reversible *archive* action) rather than `deleted_at` (permanent soft-deletion) for Cards — this round added `deleted_at` only, per the user's explicit instruction; no `archived_at` column, archive endpoint, or archiving behavior exists for Cards, and requirements.md defines no archiving requirement for either Boards or Cards.

### Impact
- Affected requirements: none (no requirements.md change).
- Affected design: `specs/design.md` (`cards` Data Model table, ordering-algorithm section, Properties 9/16/18/19/20).
- Affected implementation: `app/models/card.py`, `app/blueprints/cards/service.py`, `app/blueprints/cards/schema.py`, `app/blueprints/boards/service.py`, `app/blueprints/boards/schema.py`, new migration `migrations/versions/51f090a91652_rename_cards_position_to_order_as_float_.py`, and six test files (`tests/blueprints/{boards,analytics,search}/test_routes.py` or `test_service.py`, `tests/blueprints/comments/test_{add_comment,service,routes}.py`). Full suite (145 tests) passes; migration verified both directions against `revotask_dev`.
- Affected tasks: none — no tasks.md entry was added for this round.

## V24 - 2026-11-30
### Changes
- Split the `users` blueprint: created `app/blueprints/auth/` (`routes.py`, `service.py`, `schema.py`) holding `register_user`/`login_user`, `RegisterSchema`/`LoginSchema`, and the `POST /register`/`POST /login` routes, all moved unchanged out of `app/blueprints/users/`. `UserResponseSchema` stays in `app/blueprints/users/schema.py` (the canonical User-representation schema, still used by `get_profile`/`update_profile`); `auth/routes.py` imports it from there, the same cross-blueprint schema-import shape `cards/schema.py` already uses for `boards/schema.py`'s `CardSummarySchema`.
- `app/__init__.py`: registered the new `auth_bp` at `url_prefix="/api/auth"`; changed `users_bp`'s own registration from `url_prefix="/api/auth"` to `url_prefix="/api/users"`, per the user's explicit instruction that `users_bp`/`profile_bp` both belong under `/api/users`. Net effect: `register`/`login` stay at the same `/api/auth/register`/`/api/auth/login` paths (now served by `auth_bp` instead of `users_bp`); `change_password` moves from `PATCH /api/auth/password` to `PATCH /api/users/password`.
- `app/openapi.py`: `register`/`login`/`RegisterSchema`/`LoginSchema` now imported from `app.blueprints.auth.*` instead of `app.blueprints.users.*`.
- `tests/blueprints/users/test_routes.py`: every `PATCH "/api/auth/password"` call updated to `PATCH "/api/users/password"`; module docstring updated. No register/login route tests existed before this round, so none needed moving.
- Paired frontend change (not part of this spec's own code, but required to keep the live app working): `frontend/hooks/useAuth.ts`'s `changePassword` now calls `PATCH /api/users/password` instead of `/api/auth/password`; see `task-management-frontend`'s own CHANGELOG entry for the corresponding design.md/tasks.md updates.
- design.md and tasks.md updated to match (see Impact below). Full suite (145 tests, unchanged in count — this round moves and renames routes, it adds no new tests) passes.

### Reason
- Per user request, addressing VIOLATIONS.md's "Blueprint `auth/` terpisah (Not Met)" item: `backend.md` §1 requires one independent Blueprint per feature under `app/blueprints/<feature>/`, but registration/login (a distinct concern — issuing a token/identity) had been living inside the `users` feature directory instead of its own. The user confirmed, when asked, that moving `change_password` to `/api/users/password` (not leaving it at `/api/auth/password`) is the correct reading of their instruction that `users_bp`/`profile_bp` both belong under `/api/users`.

### Impact
- Affected requirements: none — requirements.md's Introduction explicitly excludes file structure ("implementation details ... are defined separately"), and `Auth_Service` (Glossary) remains a single logical domain component spanning Requirements 1, 2, 15, 21 regardless of which blueprint directory implements which part of it.
- Affected design: `specs/design.md` — the Architecture blueprint-structure tree (split the `users/` entry into `auth/` and `users/`), and the former single "`users` blueprint — Auth_Service (Requirements 1, 2, 15, 21)" section split into "`auth` blueprint — Auth_Service (Requirements 1, 2)" and "`users` blueprint — Auth_Service (Requirements 15, 21)", with the endpoint table updated for the new `/api/users/password` path.
- Affected implementation: new `app/blueprints/auth/{__init__,routes,service,schema}.py`; `app/blueprints/users/{routes,service,schema}.py` (register/login removed); `app/__init__.py`; `app/openapi.py`; `tests/blueprints/users/test_routes.py`; `frontend/hooks/useAuth.ts`.
- Affected tasks: new Task 38 (38.1-38.3), new Task 39 (checkpoint), both resolved in this round; Task Dependency Graph waves 64-67; Notes section updated.

## V25 - 2026-11-30
### Changes
- Moved this spec out of `.kiro/specs/task-management-backend/` to the project root as `specs/` (`requirements.md`, `design.md`, `tasks.md`, `CHANGELOG.md`, plus the Kiro-internal `.config.kiro`/`tasks.meta.json`), matching the directory layout `change-management.md` §3's own example already prescribes (`specs/<feature-name>/...`).
- Moved three of the four steering documents out of `.kiro/specs/steering/` to a new root `guidelines/` directory: `backend.md` and `frontend.md` unchanged in content and name; `data-model.md` renamed to `database.md` (content unchanged). `core.md` and `change-management.md` stay at `.kiro/specs/steering/` — neither was named in the request driving this move.
- Updated every internal reference to the old paths: `README.md`'s steering-documents paragraph; `VIOLATIONS.md`'s header, all five `data-model.md`/`database.md` guideline-reference citations, and its `specs/CHANGELOG.md` source pointers; this file's own `design.md`-location pointers (V23, V24 Impact sections); `design.md`'s own `database.md` citations (bare-filename citations in `.kiro/specs/task-management-backend/CHANGELOG.md`'s pre-V25 historical entries were left as written, per `change-management.md` §7's "never overwrite... previous decisions"); and `.kiro/specs/board-detail-nested-fields/design.md`/`tasks.md`'s pointers into this spec's `design.md`.
- `task-management-frontend` and `playwright-test` specs, and their own steering/path references, were left untouched — out of scope for this request.

### Reason
- Per user request, to satisfy a "Struktur /specs dan /guidelines di root" review item (previously "Partially Met") asking for this spec and the steering guidelines to live at the project root instead of nested under `.kiro/`, with `data-model.md` renamed to `database.md`.

### Impact
- Affected requirements: none — requirements.md's Introduction excludes file structure from its scope, same as V24.
- Affected design: none — `design.md`'s content is unchanged beyond the `data-model.md` → `database.md` citation rename described above.
- Affected implementation: none — this is a documentation/spec file-structure move; no application code references these paths.
- Affected tasks: none — no tasks.md entry was added for this round, consistent with V23's precedent for a pure file-structure change.

## V26 - 2026-11-30
### Changes
- Per user request, replaced every mention of a third-party product name (`Trello`, `Pinterest`) across the repo with generic descriptive wording, since this app is a `Kiro`-built original and the user doesn't want other products named in its own files. In this spec: `requirements.md`'s and `design.md`'s "Trello-like task management application" → "Kanban-style task management application". Elsewhere in the repo: `README.md`'s same phrase; `VIOLATIONS.md`'s quoted `database.md` rule text; `guidelines/{frontend,backend,database}.md` headings and rule text ("Trello-style archive action", "a Trello list"); `frontend/app/layout.tsx`'s page `description`; three frontend code-comment mentions (`CardLabelPicker.tsx`, `CardItem.tsx`, `useCardLabelPicker.ts`); and historical wording in this file's own V11/V12 entries and in `.kiro/specs/task-management-frontend/`'s requirements.md/design.md/tasks.md/CHANGELOG.md.
- `Kiro` itself was left alone — it's this project's actual, credited AI-workflow tool, not a product the app is being compared to.

### Reason
- Per explicit user instruction not to name other apps/products in the project's files; `Trello`/`Pinterest` were being used descriptively ("Trello-like", "Trello-style") throughout the specs, guidelines, and a few code comments.

### Impact
- Affected requirements: none in substance — only descriptive wording changed ("Trello-like" → "Kanban-style"), not any acceptance criterion.
- Affected design: none in substance — same wording-only change in design.md's opening paragraph.
- Affected implementation: `frontend/app/layout.tsx` (page metadata `description` string, user-visible), plus doc-comment wording in `CardLabelPicker.tsx`, `CardItem.tsx`, `useCardLabelPicker.ts` (comments only, no behavior change).
- Affected tasks: none.

## Before/Prompt/After Examples (Prompt Refinement Log)

The Changes/Reason/Impact entries above are version logs — what changed and why — but
they don't show the AI's initial output next to the prompt that refined it. This section
picks out six significant rounds and restates each as Before (Kiro's draft) / Prompt (the
refinement instruction) / After (the resulting final state), without altering the original
entries above. Each heading cites the CHANGELOG version(s) it's drawn from.

### R3 — Card order type (V23)

**Before (Kiro draft):** `position NUMERIC(20, 10)` — `Card.position`, bisection arithmetic in `Decimal`.

**Prompt:** "Rename `position` to `order` and change the type to `FLOAT` per the FLOAT order strategy in the brief; keep `BoardColumn.position` untouched."

**After:** `order = db.Column(db.Float, nullable=False)` — `Card.order`, bisection arithmetic in `float`; migration `51f090a91652` renames the column and type in place, preserving existing values instead of dropping and recreating it.

### Blueprint structure — `auth/` (V24)

**Before (Kiro draft):** register/login lived as a second set of routes inside `app/blueprints/users/routes.py`, sharing that file with `change_password`.

**Prompt:** "Move register/login into their own `app/blueprints/auth/` (`routes.py`, `service.py`, `schema.py`) and register `auth_bp` with `url_prefix=\"/api/auth\"`; keep `users_bp`/`profile_bp` together under `/api/users`."

**After:** new `app/blueprints/auth/{routes,service,schema}.py` holding `register_user`/`login_user`; `app/__init__.py` registers `auth_bp` at `/api/auth` and re-registers `users_bp` at `/api/users` (moving `change_password` from `PATCH /api/auth/password` to `PATCH /api/users/password`).

### R2 — Authentication token format (V4)

**Before (Kiro draft):** `itsdangerous.URLSafeTimedSerializer`-signed opaque token; expiry tracked only by a separately-computed estimate on the frontend.

**Prompt:** "Switch to a JWT so the frontend can read the token's own expiry from the standard `exp` claim instead of computing it separately."

**After:** `jwt.encode`/`jwt.decode` (PyJWT, HS256) issuing `sub`/`iat`/`exp` claims in `app/extensions.py`; `requirements.txt` swaps `itsdangerous==2.2.0` for `PyJWT==2.15.1`.

### Project wording — no third-party product names (V26)

**Before (Kiro draft):** `"Trello-like task management application"` (requirements.md, design.md, README.md, guidelines docs, a few frontend code comments).

**Prompt:** "Don't name other apps/products in the project's files — replace every Trello/Pinterest mention with generic descriptive wording."

**After:** `"Kanban-style task management application"`, with `"Trello-style archive action"` / `"a Trello list"` in `guidelines/*.md` reworded generically; `Kiro` itself left alone as the project's own credited tool.

### R17.12-17.13 — Notification list pagination (V19 → V22)

**Before (Kiro draft):** `GET /api/notifications` returns a bare JSON array of every Notification, unpaginated, with no `page`/`per_page` query parameters.

**Prompt:** "The brief asks `GET /api/notifications` to return paginated notifications using `page`/`per_page` query parameters — close this gap in the spec, then implement it."

**After:** `NotificationListQuerySchema` (`page`, `per_page`, max 100) and `list_notifications(user, page, per_page)` returning `(items, total)`; the route now returns `{"items": [...], "pagination": {"page", "per_page", "total", "total_pages"}}`.

### Analytics — resolve-before-authorize ordering (V17)

**Before (Kiro draft):** design.md's `set_done_column` pseudocode called `require_role(...)` before resolving the target Column — the opposite of the function's own surrounding prose.

**Prompt:** "Match Requirement 12.2's 'not-found before authorization' ordering, like every other mutating service already does."

**After:** `set_done_column` resolves the Column first (404 if missing), then calls `require_role`; both the code and design.md's pseudocode corrected to this order.
