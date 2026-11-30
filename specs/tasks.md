# Implementation Plan: Task Management Backend

## Overview

This plan builds the backend bottom-up: project scaffolding and cross-cutting
infrastructure (error handling, auth, authorization) first, then the database
schema for all 9 tables, then one feature blueprint at a time in dependency
order (`users` → `boards` → `memberships` → `columns` → `cards` → `labels` →
`comments` → `attachments`), matching the blueprint dependency notes in
`design.md`'s "Blueprint structure" section. Each blueprint task group adds
its schema, service, and routes, then the property-based tests (Hypothesis,
100+ examples per test, tagged `Feature: task-management-backend, Property N`)
and unit/integration tests that validate it per the design's Testing Strategy.
Properties that span more than one blueprint (sibling-append ordering,
reorder/move correctness, concurrent-conflict detection, association removal,
actor/timestamp recording) are implemented once all of their dependent
blueprints exist. Properties that span the whole resource hierarchy (derived
collections, ordered collections, cascading deletion, validation rejection,
not-found precedence) are implemented in a final cross-cutting section.

## Tasks

- [x] 1. Set up project scaffolding and core infrastructure
  - [x] 1.1 Initialize the Flask application factory, configuration, and extensions
    - Create `app/__init__.py` (app factory), `app/config.py`, and `app/extensions.py` (SQLAlchemy `db`, migration extension)
    - Create the `app/blueprints/` and `app/models/` package structure per `backend.md` Section 1
    - _Requirements: N/A (project setup)_
    - _Design: Architecture → Blueprint structure_

  - [x] 1.2 Implement the typed exception hierarchy
    - Create `app/exceptions.py` with every exception from the design's Error Handling table (`ValidationError` usage, `CrossBoardReferenceException`, `AuthenticationFailedException`, `AuthenticationRequiredException`, `NotBoardMemberException`, `InsufficientRoleException`, `CommentDeleteForbiddenException`, `UserNotFoundException`, `BoardNotFoundException`, `MembershipNotFoundException`, `ColumnNotFoundException`, `CardNotFoundException`, `LabelNotFoundException`, `LabelAssignmentNotFoundException`, `CommentNotFoundException`, `AttachmentNotFoundException`, `EmailAlreadyRegisteredException`, `MembershipAlreadyExistsException`, `SoleOwnerConflictException`, `StalePositionException`), each carrying its `code` string
    - _Requirements: 1.2, 1.3, 2.3, 2.4, 2.6, 3.4, 3.6, 3.8, 3.9, 4.2, 4.3, 4.4, 4.5, 4.7, 4.9, 5.4, 5.5, 5.6, 6.3, 6.4, 6.5, 7.2, 7.6, 7.7, 7.8, 8.3, 8.4, 8.5, 8.6, 8.7, 9.2, 9.5, 9.7, 9.8, 9.9, 10.4, 10.5, 10.6, 10.7, 11.4, 11.5, 11.6_
    - _Design: Error Handling_

  - [x] 1.3 Implement response envelope helpers and the global error handler
    - Implement `success_response(data, status)` returning `{"data": ...}` and the global handler in `app/error_handlers.py` mapping every exception in `app/exceptions.py` (plus Marshmallow `ValidationError`) to `{"error": {"code", "message", "fields"?}}` and the correct HTTP status, per `backend.md` Section 3
    - Register the handler on the app factory from Task 1.1
    - _Requirements: 1.3, 2.3, 2.6_
    - _Design: Error Handling_

  - [x] 1.4 Set up the automated test infrastructure
    - Configure `pytest` and `hypothesis` as dev dependencies; create `conftest.py` with a test database fixture that wraps each test in a transaction rolled back afterward, per the Testing Strategy's "fast and isolated from the web layer" requirement
    - _Requirements: N/A (test infrastructure)_
    - _Design: Testing Strategy → Property-based tests_

  - [ ]* 1.5 Write unit tests for error-code-to-status mapping and envelope shapes
    - One example per exception type in the Error Handling table; one example verifying a success response has `{"data": ...}` and a validation-error response additionally has `"fields"`
    - _Requirements: 1.3, 2.3_
    - _Design: Testing Strategy → Unit tests_

- [x] 2. Implement database models and migrations for the core schema
  - [x] 2.1 Create the `users` table model and migration
    - `app/models/user.py`: `id` (UUID v7 PK), `email` (CITEXT, unique), `password_hash`, `name` (`VARCHAR(100)`), `created_at`, `updated_at`
    - _Requirements: 1.1, 1.2, 1.4_
    - _Design: Data Models → `users`_

  - [x] 2.2 Create the `boards` table model and migration
    - `app/models/board.py`: `id`, `name` (`VARCHAR(100)`), `created_by`/`updated_by` FKs to `users`, `created_at`, `updated_at`
    - _Requirements: 3.1, 3.5, 3.9_
    - _Design: Data Models → `boards`_

  - [x] 2.3 Create the `board_memberships` table model and migration
    - `app/models/board_membership.py`: `id`, `board_id` FK (`ON DELETE CASCADE`), `user_id` FK (`ON DELETE CASCADE`), native `board_role` enum (`owner`/`member`/`viewer`), `created_at`, `updated_at`; `uq_board_memberships_board_id_user_id` unique constraint; `idx_board_memberships_user_id` index
    - _Requirements: 3.1, 4.1, 4.5, 4.9_
    - _Design: Data Models → `board_memberships`_

  - [x] 2.4 Create the `columns` table model and migration
    - `app/models/column.py`: `id`, `board_id` FK (`ON DELETE CASCADE`), `name` (`VARCHAR(255)`), `position` (`NUMERIC`, `ck_columns_position_non_negative`), `version` (`INTEGER DEFAULT 0`), `created_by`/`updated_by` FKs, `created_at`, `updated_at`; `idx_columns_board_id_position` index
    - _Requirements: 5.1, 5.6, 6.1, 6.3_
    - _Design: Data Models → `columns`_

  - [x] 2.5 Create the `labels` table model and migration
    - `app/models/label.py`: `id`, `board_id` FK (`ON DELETE CASCADE`), `name` (`VARCHAR(50)`), `color` (`VARCHAR(20)` with `ck_labels_color` allowed-value check), `created_at`, `updated_at`; `idx_labels_board_id` index
    - _Requirements: 9.1, 9.2_
    - _Design: Data Models → `labels`_

  - [x] 2.6 Create the `cards` table model and migration
    - `app/models/card.py`: `id`, `column_id` FK (`ON DELETE CASCADE`), `title` (`VARCHAR(255)`), `description` (`TEXT`), `due_date` (`DATE`), `position` (`NUMERIC`, `ck_cards_position_non_negative`), `version` (`INTEGER DEFAULT 0`), `column_entered_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`), `created_by`/`updated_by` FKs, `created_at`, `updated_at`; `idx_cards_column_id_position` index
    - _Requirements: 7.1, 7.2, 8.1, 8.6, 13.1_
    - _Design: Data Models → `cards`_

  - [x] 2.7 Create the `card_labels` junction table model and migration
    - `app/models/card_label.py`: composite PK `(card_id, label_id)`, both FKs `ON DELETE CASCADE`, `created_at`; `idx_card_labels_label_id` index
    - _Requirements: 9.3, 9.4, 9.6, 9.7_
    - _Design: Data Models → `card_labels`_

  - [x] 2.8 Create the `comments` table model and migration
    - `app/models/comment.py`: `id`, `card_id` FK (`ON DELETE CASCADE`), `author_id` FK to `users` (`ON DELETE RESTRICT`), `body` (`VARCHAR(2000)`), `created_at`; `idx_comments_card_id_created_at` index
    - _Requirements: 10.1, 10.2, 10.5_
    - _Design: Data Models → `comments`_

  - [x] 2.9 Create the `attachments` table model and migration
    - `app/models/attachment.py`: `id`, `card_id` FK (`ON DELETE CASCADE`), `uploaded_by` FK to `users` (`ON DELETE RESTRICT`), `filename` (`VARCHAR(255)`), `file_size_bytes` (`INTEGER`, `ck_attachments_file_size_bytes`), `storage_key` (`TEXT`), `created_at`; `idx_attachments_card_id_created_at` index
    - _Requirements: 11.1, 11.2, 11.6_
    - _Design: Data Models → `attachments`_

- [x] 3. Checkpoint - run all migrations against a clean database and confirm every model imports without circular dependencies
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Implement shared authentication and authorization infrastructure
  - [x] 4.1 Implement token issuance/validation and the `@token_required` decorator
    - Add to `app/extensions.py`: token signing/verification with a 24-hour (86400s) expiry, and a `token_required` decorator that rejects missing/malformed/expired tokens with `AuthenticationRequiredException`
    - _Requirements: 2.2, 2.5, 2.6_
    - _Design: `users` blueprint — Auth_Service; Error Handling_

  - [x] 4.2 Implement the shared `derive_board_id` / `require_role` authorization helper
    - Create `app/authorization.py` implementing `derive_board_id(resource)` (Column/Label → own `board_id`; Card → `column.board_id`; Comment/Attachment → `card.column.board_id`) and `require_role(user, board_id, minimum_role)` enforcing the `owner > member > viewer` hierarchy, raising `NotBoardMemberException`/`InsufficientRoleException`
    - _Requirements: 12.1, 12.2, 12.3, 12.4_
    - _Design: Components and Interfaces → Shared authorization helper_

  - [ ]* 4.3 Write property test for Property 26: board derivation correctness
    - **Property 26: Board derivation correctness** — for any Column, Card, Label, Comment, or Attachment, `derive_board_id` equals the resource's true owning Board
    - **Validates: Requirements 12.1**

  - [ ]* 4.4 Write property test for Property 28: role-hierarchy authorization
    - **Property 28: Role-hierarchy authorization** — for any declared minimum role and any requesting user, `require_role` permits the operation if and only if the user's membership role is at or above the minimum in `owner > member > viewer`
    - **Validates: Requirements 3.4, 3.6, 4.4, 5.4, 6.4, 7.6, 8.7, 9.8, 10.6, 11.4, 12.3, 12.4**

  - [ ]* 4.5 Write property test for Property 6: protected-endpoint token enforcement
    - **Property 6: Protected-endpoint token enforcement** — for any protected route and any request with no token, a malformed token, or an expired token, `@token_required` rejects the request with an authentication-required error without invoking the wrapped view
    - **Validates: Requirements 2.6**

  - [ ]* 4.6 Write unit test for route-to-auth wiring
    - Verify `@token_required` is applied to every registered route except `POST /api/auth/register` and `POST /api/auth/login`
    - _Requirements: 2.5_

  - [ ]* 4.7 Write unit test for the token expiry boundary
    - Verify a token issued at `t` is valid at `t + 86399s` and expired at `t + 86400s`
    - _Requirements: 2.2_

- [x] 5. Checkpoint - ensure authentication and authorization tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement the `users` blueprint (Auth_Service)
  - [x] 6.1 Implement `RegisterSchema` and `LoginSchema`
    - `app/blueprints/users/schema.py`: email (1-254 chars, format), password (8-128 chars), name (1-100 chars) for registration; email/password for login
    - _Requirements: 1.1, 1.3, 2.3_
    - _Design: `users` blueprint — Auth_Service_

  - [x] 6.2 Implement `auth_service.register_user` and `auth_service.login_user`
    - `app/blueprints/users/service.py`: hash passwords, enforce case-insensitive email uniqueness via `EmailAlreadyRegisteredException`, issue tokens on login, raise a single `AuthenticationFailedException` for both unknown email and wrong password
    - _Requirements: 1.1, 1.2, 1.4, 2.1, 2.4_
    - _Design: `users` blueprint — Auth_Service_

  - [x] 6.3 Implement `users` routes and register the blueprint
    - `app/blueprints/users/routes.py`: `POST /api/auth/register`, `POST /api/auth/login`; register the blueprint on the app factory from Task 1.1
    - _Requirements: 1.1, 2.1_
    - _Design: `users` blueprint — Auth_Service_

  - [ ]* 6.4 Write property test for Property 1: registration success
    - **Property 1: Registration success** — for any email (1-254 chars, valid format) not already belonging to a User, any password (8-128 chars), and any name (1-100 chars), registering creates a User and returns its id, email, and name
    - **Validates: Requirements 1.1**

  - [ ]* 6.5 Write property test for Property 2: duplicate email rejected
    - **Property 2: Duplicate email rejected** — for any two registration requests whose emails are equal under case-insensitive comparison, the second is rejected with a conflict error and no second User is created
    - **Validates: Requirements 1.2**

  - [ ]* 6.6 Write property test for Property 3: password confidentiality
    - **Property 3: Password confidentiality** — for any registered User, no API response contains the plaintext password, and the persisted credential is a hash not equal to the plaintext password
    - **Validates: Requirements 1.4**

  - [ ]* 6.7 Write property test for Property 4: login round trip
    - **Property 4: Login round trip** — for any registered User and their correct password, login succeeds and returns a token with that User's id, email, and name
    - **Validates: Requirements 2.1**

  - [ ]* 6.8 Write property test for Property 5: authentication error non-disclosure
    - **Property 5: Authentication error non-disclosure** — for any well-formed email/password pair not matching an existing User's credentials, whether the email is unknown or the password is wrong, login is rejected with the same authentication-error code and message
    - **Validates: Requirements 2.4**

  - [ ]* 6.9 Write unit test verifying `password_hash` is never serialized
    - Assert no dumped response from registration, login, or any membership/user-referencing endpoint contains `password_hash` or the plaintext password
    - _Requirements: 1.4_

- [ ] 7. Checkpoint - ensure `users` blueprint tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Implement the `boards` blueprint (Board_Service)
  - [x] 8.1 Implement `CreateBoardSchema`, `UpdateBoardSchema`, and board response schemas
    - `app/blueprints/boards/schema.py`: `name` (1-100 chars, non-whitespace) for create/update; `BoardResponseSchema`; `BoardDetailResponseSchema` nesting ordered Columns and each Column's ordered Cards
    - _Requirements: 3.1, 3.5, 3.9_
    - _Design: `boards` blueprint — Board_Service_

  - [x] 8.2 Implement `board_service`: `create_board`, `list_boards`, `get_board`, `update_board`, `delete_board`
    - `app/blueprints/boards/service.py`: `create_board` also creates an `owner` `BoardMembership`; `get_board`/`update_board`/`delete_board` use `require_role` from Task 4.2 (`viewer` for read, `owner` for update/delete); `delete_board` cascades via the FK `ON DELETE CASCADE` chain
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_
    - _Design: `boards` blueprint — Board_Service_

  - [x] 8.3 Implement `boards` routes and register the blueprint
    - `app/blueprints/boards/routes.py`: `POST /api/boards`, `GET /api/boards`, `GET /api/boards/<board_id>`, `PATCH /api/boards/<board_id>`, `DELETE /api/boards/<board_id>`
    - _Requirements: 3.1, 3.2, 3.3, 3.5, 3.7_
    - _Design: `boards` blueprint — Board_Service_

  - [ ]* 8.4 Write property test for Property 7: board creation grants ownership
    - **Property 7: Board creation grants ownership** — for any authenticated User and any valid Board name, creating a Board also creates a BoardMembership for that User with role `owner`
    - **Validates: Requirements 3.1**

- [x] 9. Implement the `memberships` blueprint (Membership_Service)
  - [x] 9.1 Implement `InviteMemberSchema` and `ChangeRoleSchema`
    - `app/blueprints/memberships/schema.py`: invite by email with role restricted to `member`/`viewer`; role-change restricted to `member`/`viewer`
    - _Requirements: 4.5_
    - _Design: `memberships` blueprint — Membership_Service_

  - [x] 9.2 Implement `membership_service`: `invite_member`, `list_members`, `change_role`, `remove_member`
    - `app/blueprints/memberships/service.py`: `invite_member` looks up the invited email via `users` service (`UserNotFoundException` if none) and rejects an existing membership (`MembershipAlreadyExistsException`); `change_role`/`remove_member` resolve the target membership (`MembershipNotFoundException` if none) and enforce the sole-owner invariant (`SoleOwnerConflictException`) before mutating; all four use `require_role` (`owner` except `list_members` at `viewer`)
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11_
    - _Design: `memberships` blueprint — Membership_Service_

  - [x] 9.3 Implement `memberships` routes and register the blueprint
    - `app/blueprints/memberships/routes.py`: `POST /api/boards/<board_id>/members`, `GET /api/boards/<board_id>/members`, `PATCH /api/boards/<board_id>/members/<user_id>`, `DELETE /api/boards/<board_id>/members/<user_id>`
    - _Requirements: 4.1, 4.6, 4.8, 4.10_
    - _Design: `memberships` blueprint — Membership_Service_

  - [ ]* 9.4 Write property test for Property 12: membership role assignment
    - **Property 12: Membership role assignment** — for any owner inviting an existing, not-yet-member registered User with role `member`/`viewer`, or changing an existing non-owner membership's role to `member`/`viewer`, the target membership's role equals the requested role afterward
    - **Validates: Requirements 4.1, 4.6**

  - [ ]* 9.5 Write property test for Property 13: duplicate invite conflict
    - **Property 13: Duplicate invite conflict** — for any email already holding a membership on a Board, a repeated invitation for that email on that Board is rejected with a conflict error and the Board's membership rows are unchanged
    - **Validates: Requirements 4.2**

  - [ ]* 9.6 Write property test for Property 14: membership removal
    - **Property 14: Membership removal** — for any existing non-owner membership removed by the Board's owner, no membership row for that User/Board pair exists afterward
    - **Validates: Requirements 4.8**

  - [ ]* 9.7 Write property test for Property 15: sole-owner protection
    - **Property 15: Sole-owner protection** — for any Board with exactly one owner membership, a request to change its role or remove it is rejected with a conflict error and its role/existence are unchanged
    - **Validates: Requirements 4.9**

- [ ] 10. Checkpoint - ensure `boards` and `memberships` blueprint tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Implement the `columns` blueprint (Column_Service)
  - [x] 11.1 Implement `CreateColumnSchema`, `RenameColumnSchema`, and `ReorderColumnSchema`
    - `app/blueprints/columns/schema.py`: `name` (1-255 chars, non-whitespace) for create/rename; `target_position` (non-negative integer) plus `version` for reorder
    - _Requirements: 5.6, 6.5_
    - _Design: `columns` blueprint — Column_Service_

  - [x] 11.2 Implement `column_service`: `create_column`, `rename_column`, `delete_column`
    - `app/blueprints/columns/service.py`: `create_column` assigns a `position` after the Board's existing Columns; `delete_column` cascades to Cards and their Comments/Attachments/Label associations; all three use `require_role` at `member`, resolving the Column against the path's `board_id` first (`ColumnNotFoundException` before authorization)
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_
    - _Design: `columns` blueprint — Column_Service_

  - [x] 11.3 Implement `column_service.reorder_column` with optimistic locking
    - Add to `app/blueprints/columns/service.py`: validate `target_position` is in range, lock the Board's Column rows, re-check `version` (raise `StalePositionException` on mismatch), compute the midpoint `position`, update the moved row's `position`/`version` within one transaction
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_
    - _Design: Data Models → Position-based ordering and optimistic locking_

  - [x] 11.4 Implement `columns` routes and register the blueprint
    - `app/blueprints/columns/routes.py`: `POST /api/boards/<board_id>/columns`, `PATCH /api/boards/<board_id>/columns/<column_id>`, `DELETE /api/boards/<board_id>/columns/<column_id>`, `PATCH /api/boards/<board_id>/columns/<column_id>/position`
    - _Requirements: 5.1, 5.2, 5.3, 6.1_
    - _Design: `columns` blueprint — Column_Service_

  - [ ]* 11.5 Write integration test for column reorder transaction atomicity
    - Force a failure partway through the multi-row reorder update and verify the transaction rolls back with no partial `position` change
    - _Requirements: 6.2_

- [ ] 12. Checkpoint - ensure `columns` blueprint tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 13. Implement the `cards` blueprint (Card_Service)
  - [x] 13.1 Implement `CreateCardSchema`, `UpdateCardSchema`, and `MoveCardSchema`
    - `app/blueprints/cards/schema.py`: `title` (1-255 chars), `description` (max 10,000 chars), `due_date` (ISO 8601 date) for create/update, never accepting `column_entered_at`/`is_stale`/`days_in_column`; `target_column_id` and `target_position` plus `version` for move
    - _Requirements: 7.2, 8.5, 13.7_
    - _Design: `cards` blueprint — Card_Service; Card staleness computation_

  - [x] 13.2 Implement `card_service.compute_staleness` and the core Card CRUD operations
    - `app/blueprints/cards/service.py`: pure `compute_staleness(column_entered_at, now)` helper per design; `create_card` sets `column_entered_at = now()` and assigns a `position` after the Column's existing Cards; `get_card` returns the Card with `label_ids`, `comment_count`, `is_stale`, `days_in_column`; `update_card` and `delete_card` (cascading to Comments/Attachments); all use `require_role` (`viewer` for read, `member` for write), resolving the Card against the path's Column/Board first
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 13.1, 13.4, 13.5, 13.6, 13.7_
    - _Design: Card staleness computation (R13)_

  - [x] 13.3 Implement `card_service.move_card` with optimistic locking
    - Add to `app/blueprints/cards/service.py`: validate the target Column belongs to the same Board (`CrossBoardReferenceException`) and `target_position` is in range, lock the source/target Columns' Card rows, re-check `version` (`StalePositionException` on mismatch), compute the midpoint `position`, update `column_entered_at` only when the target Column differs from the current one, commit within one transaction
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 13.2, 13.3_
    - _Design: Data Models → Position-based ordering and optimistic locking_

  - [x] 13.4 Implement `cards` routes and register the blueprint
    - `app/blueprints/cards/routes.py`: `POST .../columns/<column_id>/cards`, `GET .../cards/<card_id>`, `PATCH .../cards/<card_id>`, `DELETE .../cards/<card_id>`, `PATCH /api/boards/<board_id>/cards/<card_id>/move`
    - _Requirements: 7.1, 7.3, 7.4, 7.5, 8.1_
    - _Design: `cards` blueprint — Card_Service_

  - [ ]* 13.5 Write property test for Property 16: sibling append ordering
    - **Property 16: Sibling append ordering** — for any Board's existing Columns, a new Column's `position` exceeds every existing Column's; for any Column's existing Cards, a new Card's `position` exceeds every existing Card's; the sibling count increases by exactly one in both cases
    - **Validates: Requirements 5.1, 7.1**

  - [ ]* 13.6 Write property test for Property 17: resource field update
    - **Property 17: Resource field update** — for any Column renamed with a valid name, its `name` equals the submitted value afterward; for any Card updated with a valid combination of title/description/due_date, each submitted field equals its new value and unsubmitted fields are unchanged
    - **Validates: Requirements 5.2, 7.3**

  - [ ]* 13.7 Write property test for Property 18: reorder/move algorithm correctness
    - **Property 18: Reorder/move algorithm correctness** — for any Board and valid target position, moving a Column results in it occupying that position when read back ordered by `position`, with other Columns' relative order unchanged; for any Card and valid target Column/position, the Card occupies that Column/position when read back, with other Cards' relative order unchanged
    - **Validates: Requirements 6.1, 8.1**

  - [ ]* 13.8 Write property test for Property 19: concurrent reorder conflict detection
    - **Property 19: Concurrent reorder conflict detection** — for any Column reorder or Card move based on a stale `version`, the request is rejected with a conflict error and no `position` changes
    - **Validates: Requirements 6.3, 8.6**

  - [ ]* 13.9 Write property test for Property 20: cross-board move rejection
    - **Property 20: Cross-board move rejection** — for any Card move whose target Column belongs to a different Board than the Card's current Column, the request is rejected with a validation error and the Card's Column/position are unchanged
    - **Validates: Requirements 8.3**

  - [ ]* 13.10 Write property test for Property 29: column-entered-at lifecycle
    - **Property 29: Column-entered-at lifecycle** — for any Card, `column_entered_at` equals the creation timestamp after creation, equals the move timestamp after a cross-Column move, and is unchanged after a same-Column reorder
    - **Validates: Requirements 13.1, 13.2, 13.3**

  - [ ]* 13.11 Write property test for Property 30: staleness computation
    - **Property 30: Staleness computation** — for any Card and read instant, `is_stale` is `true` iff at least 120 hours elapsed since `column_entered_at`, and `days_in_column` equals elapsed hours / 24 floored to 2 decimals with a minimum of 0; any supplied `column_entered_at`/`is_stale`/`days_in_column` on create/update has no effect
    - **Validates: Requirements 13.4, 13.5, 13.6, 13.7**

  - [ ]* 13.12 Write integration test for card move transaction atomicity
    - Force a failure partway through the multi-row move update and verify the transaction rolls back with no partial `position` change
    - _Requirements: 8.2_

- [ ] 14. Checkpoint - ensure `columns` and `cards` blueprint tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 15. Implement the `labels` blueprint (Label_Service)
  - [x] 15.1 Implement `CreateLabelSchema` and `AssignLabelSchema`
    - `app/blueprints/labels/schema.py`: `name` (1-50 chars) and `color` restricted to the Board's predefined allowed color set
    - _Requirements: 9.2, 9.5_
    - _Design: `labels` blueprint — Label_Service_

  - [x] 15.2 Implement `label_service`: `create_label`, `delete_label`, `assign_label`, `remove_label_assignment`
    - `app/blueprints/labels/service.py`: `delete_label` removes all its Card associations; `assign_label` validates same-Board (`CrossBoardReferenceException` otherwise) and is idempotent (no error on an existing association); `remove_label_assignment` raises `LabelAssignmentNotFoundException` when no association exists; all use `require_role` at `member`, resolving the Label against the path's Board first
    - _Requirements: 9.1, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9_
    - _Design: `labels` blueprint — Label_Service_

  - [x] 15.3 Implement `labels` routes and register the blueprint
    - `app/blueprints/labels/routes.py`: `POST /api/boards/<board_id>/labels`, `DELETE /api/boards/<board_id>/labels/<label_id>`, `POST /api/boards/<board_id>/cards/<card_id>/labels`, `DELETE /api/boards/<board_id>/cards/<card_id>/labels/<label_id>`
    - _Requirements: 9.1, 9.3, 9.4, 9.6_
    - _Design: `labels` blueprint — Label_Service_

  - [ ]* 15.4 Write property test for Property 21: label creation
    - **Property 21: Label creation** — for any valid Label name (1-50 chars) and any color from the Board's predefined allowed set, creating the Label succeeds and the stored `name`/`color` equal the submitted values
    - **Validates: Requirements 9.1**

  - [ ]* 15.5 Write property test for Property 22: label assignment idempotence and board-scoping
    - **Property 22: Label assignment idempotence and board-scoping** — for any Card and Label on the same Board, assigning the Label one or more times results in exactly one association with no error on repeats; for any Card and Label on different Boards, assignment is rejected with a validation error and no association is created
    - **Validates: Requirements 9.4, 9.5**

  - [x] 15.6 Implement `list_labels` and `update_label` (R9.10-R9.12)
    - `app/blueprints/labels/schema.py`: `UpdateLabelSchema` (subclasses `CreateLabelSchema` — same `name`/`color` validation, submitted together as a full replace); `app/blueprints/labels/service.py`: `list_labels(board_id, current_user)` (`viewer` minimum, ordered by `created_at`) and `update_label(board_id, label_id, data, current_user)` (resolves the Label against `board_id` first — `LabelNotFoundException` — then `require_role` at `member`); `app/blueprints/labels/routes.py`: `GET /api/boards/<board_id>/labels`, `PATCH /api/boards/<board_id>/labels/<label_id>`; registered both with `app/openapi.py`
    - _Requirements: 9.8, 9.9, 9.10, 9.11, 9.12, 14.1_
    - _Design: `labels` blueprint — Label_Service_
    - Resolved 2026-11-23: added per user request, to back the frontend's new card-level Label picker, which needs every Board Label on open (not only ones created client-side this session) and a way to rename/recolor an existing one. New `tests/blueprints/labels/test_routes.py` (8 integration tests: list scoping/empty-list/viewer-read/non-member-403, update rename+recolor/invalid-color/viewer-403/mismatched-board-404). Full suite (104 tests: the pre-existing 96 plus these 8) passes. Also fixed a pytest collection error this surfaced: `tests/blueprints/search/test_routes.py` and this new file both lacked `__init__.py` (every other `tests/blueprints/*/` package has one), which made two same-named `test_routes.py` modules collide once both existed — added the missing `__init__.py` to both.

- [x] 16. Implement the `comments` blueprint (Comment_Service)
  - [x] 16.1 Implement `AddCommentSchema`
    - `app/blueprints/comments/schema.py`: `body` (1-2000 chars, non-whitespace-only)
    - _Requirements: 10.5_
    - _Design: `comments` blueprint — Comment_Service_

  - [x] 16.2 Implement `comment_service`: `add_comment`, `list_comments`, `delete_comment`
    - `app/blueprints/comments/service.py`: `add_comment` records the submitting User as author and the creation timestamp; `list_comments` orders ascending by `created_at`; `delete_comment` permits the author or the Board's `owner`, otherwise raises `CommentDeleteForbiddenException`; resolves the Comment against the path's Card first (`CommentNotFoundException` before authorization)
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.6, 10.7_
    - _Design: `comments` blueprint — Comment_Service_

  - [x] 16.3 Implement `comments` routes and register the blueprint
    - `app/blueprints/comments/routes.py`: `POST /api/boards/<board_id>/cards/<card_id>/comments`, `GET /api/boards/<board_id>/cards/<card_id>/comments`, `DELETE /api/boards/<board_id>/cards/<card_id>/comments/<comment_id>`
    - _Requirements: 10.1, 10.2, 10.3_
    - _Design: `comments` blueprint — Comment_Service_

  - [ ]* 16.4 Write property test for Property 25: comment deletion authorization
    - **Property 25: Comment deletion authorization** — for any Comment, deletion succeeds when the requester is its author or holds `owner` on its Board, and it no longer exists afterward; for any other requester, the request is rejected with a forbidden error and the Comment is unchanged
    - **Validates: Requirements 10.3, 10.4**

- [x] 17. Implement the `attachments` blueprint (Attachment_Service)
  - [x] 17.1 Implement `AddAttachmentSchema`
    - `app/blueprints/attachments/schema.py`: file (at most 10 MB) and `filename` (at most 255 chars)
    - _Requirements: 11.6_
    - _Design: `attachments` blueprint — Attachment_Service_

  - [x] 17.2 Implement `attachment_service`: `add_attachment`, `list_attachments`, `delete_attachment`
    - `app/blueprints/attachments/service.py`: `add_attachment` stores a file reference via a storage backend interface (mocked in tests), recording the uploading User and timestamp; `list_attachments` orders by upload timestamp; `delete_attachment` removes the record and its stored file reference; resolves the Attachment against the path's Card first (`AttachmentNotFoundException` before authorization)
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_
    - _Design: `attachments` blueprint — Attachment_Service_

  - [x] 17.3 Implement `attachments` routes and register the blueprint
    - `app/blueprints/attachments/routes.py`: `POST /api/boards/<board_id>/cards/<card_id>/attachments`, `GET /api/boards/<board_id>/cards/<card_id>/attachments`, `DELETE /api/boards/<board_id>/cards/<card_id>/attachments/<attachment_id>`
    - _Requirements: 11.1, 11.2, 11.3_
    - _Design: `attachments` blueprint — Attachment_Service_

  - [ ]* 17.4 Write property test for Property 23: association removal
    - **Property 23: Association removal** — for any existing Card-Label association removed, or any existing Attachment deleted, by an authorized User, the target no longer exists afterward while the referenced Label/Card/Board are otherwise unaffected
    - **Validates: Requirements 9.6, 11.3**

  - [ ]* 17.5 Write property test for Property 24: comment/attachment actor-and-timestamp recording
    - **Property 24: Comment/attachment actor-and-timestamp recording** — for any valid Comment added to a Card, its author equals the submitting User and `created_at` equals the creation time; for any valid Attachment added, its uploader equals the submitting User and its upload timestamp equals the creation time
    - **Validates: Requirements 10.1, 11.1**

  - [ ]* 17.6 Write unit test verifying `storage_key` is never serialized
    - Assert no dumped Attachment response (create, list, detail) contains `storage_key`
    - _Requirements: 11.2_

  - [ ]* 17.7 Write integration test for attachment storage round trip
    - Using a mocked storage backend, verify an uploaded file is retrievable by its stored `storage_key` and that deleting the Attachment removes the underlying stored object
    - _Requirements: 11.1, 11.3_

- [ ] 18. Checkpoint - ensure `labels`, `comments`, and `attachments` blueprint tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 19. Implement cross-cutting correctness properties and final integration tests
  - [ ]* 19.1 Write property test for Property 8: derived-collection accuracy
    - **Property 8: Derived-collection accuracy** — for any User, the Board list returned contains exactly the Boards they have membership on; for any Board, the member list contains exactly its memberships' user id/name/email/role; for any Card, the returned `label_ids` equal its actual assigned Label ids and `comment_count` equals its actual Comment count
    - **Validates: Requirements 3.2, 4.10, 7.4**

  - [ ]* 19.2 Write property test for Property 9: ordered-collection consistency
    - **Property 9: Ordered-collection consistency** — for any Board's Columns, a Column's Cards, a Card's Comments, or a Card's Attachments, the returned collection is ordered non-decreasing by its documented ordering key
    - **Validates: Requirements 3.3, 10.2, 11.2**

  - [ ]* 19.3 Write property test for Property 10: cascading deletion
    - **Property 10: Cascading deletion** — for any deleted Board, Column, or Card, every descendant record reachable through the documented parent-child hierarchy no longer exists afterward; for any deleted Label, every Card-Label association referencing it no longer exists while the associated Cards are unaffected
    - **Validates: Requirements 3.7, 5.3, 7.5, 9.3**

  - [ ]* 19.4 Write property test for Property 11: request validation rejection
    - **Property 11: Request validation rejection** — for any create/update request to a User, Board, Column, Card, Label, Comment, Attachment, or BoardMembership-role where at least one field falls outside its documented bounds, the request is rejected with a validation error identifying every such field, and no resource is created or modified
    - **Validates: Requirements 1.3, 2.3, 3.9, 4.5, 5.6, 6.5, 7.2, 8.5, 9.2, 10.5, 11.6**

  - [ ]* 19.5 Write property test for Property 27: not-found precedence
    - **Property 27: Not-found precedence** — for any request referencing a Board/Column/Card/Label/Comment/Attachment/BoardMembership identifier that does not exist or does not belong to the parent/Board specified in the path, the request is rejected with a not-found error without evaluating the requester's membership
    - **Validates: Requirements 3.8, 4.3, 4.7, 5.5, 7.7, 7.8, 8.4, 9.7, 9.9, 10.7, 11.5, 12.2**

  - [ ]* 19.6 Write integration test for end-to-end board deletion cascade
    - Through the full HTTP stack, create a Board with Columns, Cards, Labels, Comments, Attachments, and extra Memberships, delete the Board, and verify every descendant table has no remaining rows for that Board id
    - _Requirements: 3.7_

- [x] 20. Implement OpenAPI/Swagger API documentation
  - [x] 20.1 Implement `app/openapi.py` building the APISpec instance
    - Build an `apispec.APISpec` (OpenAPI 3.0.x) with `FlaskPlugin` and `MarshmallowPlugin`; register the `bearerAuth` HTTP bearer security scheme; register every blueprint's existing input/output Marshmallow schemas and path operations (reusing existing route docstrings/schemas, not re-declaring shapes); each operation's `responses` enumerates its success status plus the applicable error statuses from the Error Handling table
    - _Requirements: 14.1, 14.3, 14.4, 14.6_
    - _Design: Components and Interfaces → API documentation (OpenAPI/Swagger)_

  - [x] 20.2 Implement `/api/openapi.json` and `/api/docs` routes
    - Serve `spec.to_dict()` as JSON at `GET /api/openapi.json`; serve a minimal static Swagger UI HTML page (via `swagger-ui-bundle` static assets or a CDN-hosted `swagger-ui-dist` build) at `GET /api/docs`, configured to fetch `/api/openapi.json`; register both routes WITHOUT `@token_required`
    - _Requirements: 14.2, 14.5_
    - _Design: Components and Interfaces → API documentation (OpenAPI/Swagger)_

  - [ ]* 20.3 Write integration test for OpenAPI document validity and completeness
    - Assert `GET /api/openapi.json` returns 200 with valid JSON parseable as an OpenAPI document, and that it includes a path entry for every route registered across all blueprints
    - _Requirements: 14.1, 14.3, 14.4_

  - [ ]* 20.4 Write integration test for documentation route accessibility
    - Assert `GET /api/openapi.json` and `GET /api/docs` both return 200 with no Authorization header, a malformed token, and an expired token
    - _Requirements: 14.5_

- [x] 21. Implement password change (Requirement 15)
  - [x] 21.1 Implement `ChangePasswordSchema` and `change_password` service
    - `app/blueprints/users/schema.py`: `ChangePasswordSchema` (`current_password` required non-blank, `new_password` required `Length(8, 128)`); `app/exceptions.py`: `IncorrectPasswordException` (code `AUTHENTICATION_FAILED`, distinct message, added to `error_handlers.py`'s `_EXCEPTION_STATUS_MAP`); `app/blueprints/users/service.py`: `change_password(user, data)` verifies `current_password` via `check_password_hash`, raises on mismatch, otherwise hashes and persists `new_password`
    - _Requirements: 15.1, 15.2, 15.3, 15.5_
    - _Design: `users` blueprint — Auth_Service; Error Handling_

  - [x] 21.2 Implement `PATCH /api/auth/password` route
    - `app/blueprints/users/routes.py`: `@users_bp.patch("/password")` with `@token_required`, loads `ChangePasswordSchema`, calls `change_password(g.current_user, data)`, returns the updated User via the existing `UserResponseSchema`
    - _Requirements: 15.1, 15.4_
    - _Design: `users` blueprint — Auth_Service_

  - [x] 21.3 Write route tests for password change
    - `tests/blueprints/users/test_routes.py` (new): success (old password rejected, new password accepted on a subsequent login); wrong current password (401, hash unchanged); missing/too-short/too-long `new_password` (400); no token (401)
    - _Requirements: 15.1, 15.2, 15.3, 15.4_

- [x] 23. Implement Card Assignment (Requirement 16)
  - [x] 23.1 Add `InvalidAssigneeException` and the `require_board_membership` authorization helper
    - `app/exceptions.py`: add `InvalidAssigneeException` (code `INVALID_ASSIGNEE`), registered in `error_handlers.py`'s `_EXCEPTION_STATUS_MAP` (400); `app/authorization.py`: add `require_board_membership(user_id, board_id)` checking the *target* user holds any `BoardMembership` row on the derived Board, raising `InvalidAssigneeException` otherwise
    - _Requirements: 16.4, 16.5_
    - _Design: Card Assignment (Requirement 16); Error Handling_

  - [x] 23.2 Add `cards.assignee_id` column and migration
    - `app/models/card.py`: `assignee_id` (`UUID`, `NULL REFERENCES users(id) ON DELETE SET NULL`, indexed `idx_cards_assignee_id`); migration adding the column and index
    - _Requirements: 16.1, 16.2, 16.3, 16.7_
    - _Design: Data Models → `cards`_

  - [x] 23.3 Extend `UpdateCardSchema` and `card_service.update_card` with `assignee_id`
    - `app/blueprints/cards/schema.py`: optional nullable `assignee_id` (UUID) on `UpdateCardSchema`; `app/blueprints/cards/service.py`'s `update_card`: when `assignee_id` is present, validate it via `require_board_membership` (Task 23.1) before assigning, replacing any existing Assignee (plain column assignment satisfies R16.7); reuses the existing `member`-minimum role check already made for every Card update
    - _Requirements: 16.1, 16.2, 16.4, 16.5, 16.7_
    - _Design: Card Assignment (Requirement 16)_

  - [x] 23.4 Add `assignee_id` to `CardResponseSchema`/`CardSummarySchema`
    - Dump-only `assignee_id` field, serialized the same way `label_ids` already is, on both schemas so Card detail and Column-list reads include it
    - _Requirements: 16.3_
    - _Design: Card Assignment (Requirement 16)_

  - [x] 23.5 Extend `membership_service.remove_member` to clear `assignee_id` on removal
    - `app/blueprints/memberships/service.py`: inside the same transaction as the membership deletion, clear `assignee_id` to `NULL` on every Card on that Board currently assigned to the removed User
    - _Requirements: 16.6_
    - _Design: Card Assignment (Requirement 16)_

  - [ ]* 23.6 Write property test for Property 32: assignee must be a Board member
    - **Property 32: Assignee must be a Board member** — for any Card and any User, an assignment request succeeds if and only if that User holds a BoardMembership (any Role) on the Card's Board; otherwise it is rejected with a validation error and the Card's Assignee is unchanged
    - **Validates: Requirements 16.1, 16.4**

  - [ ]* 23.7 Write property test for Property 33: assignee replacement, not accumulation
    - **Property 33: Assignee replacement, not accumulation** — for any Card assigned to User A and then assigned to User B, the Card's Assignee afterward is B alone, never both and never a list
    - **Validates: Requirements 16.7**

  - [ ]* 23.8 Write property test for Property 34: assignee cleared on membership removal
    - **Property 34: Assignee cleared on membership removal** — for any User whose BoardMembership on a Board is removed, every Card on that Board whose Assignee was that User has its Assignee cleared to none afterward, and every other Card's Assignee on that Board is unchanged
    - **Validates: Requirements 16.6**

- [x] 24. Implement Notifications (Requirement 17)
  - [x] 24.1 Create the `notifications` table model and migration
    - `app/models/notification.py`: `id`, `user_id` FK (`ON DELETE CASCADE`), `type` (`VARCHAR(20)` + `ck_notifications_type` allowed-value check), `message` (`TEXT`), `board_id` FK (`ON DELETE CASCADE`), `card_id` FK (`ON DELETE SET NULL`, nullable), `actor_id` FK (`ON DELETE SET NULL`, nullable), `is_read` (`BOOLEAN DEFAULT false`), `created_at`; `idx_notifications_user_id_created_at`, `idx_notifications_user_id_is_read`, `idx_notifications_card_id_type` indexes
    - _Requirements: 17.6, 17.7, 17.8, 17.11_
    - _Design: Data Models → `notifications`_

  - [x] 24.2 Implement the Notification response schema
    - `app/blueprints/notifications/schema.py`: `NotificationResponseSchema` (message, type, read state, `board_id`, `card_id`)
    - _Requirements: 17.7_
    - _Design: Notifications (Requirement 17)_

  - [x] 24.3 Implement `notification_service`'s core CRUD: list, unread count, mark-read, mark-all-read
    - `app/blueprints/notifications/service.py`: `list_notifications(user)` ordered by `created_at` descending, scoped to `Notification.user_id == user.id`; `unread_count(user)`; `mark_read(user, notification_id)` raising `NotificationNotFoundException` when the id doesn't exist or belongs to someone else; `mark_all_read(user)`
    - _Requirements: 17.7, 17.8, 17.9, 17.10_
    - _Design: Notifications (Requirement 17)_

  - [x] 24.4 Implement the event-driven `notify_*` functions and wire them into existing services
    - `notification_service.notify_comment_added(card, comment, actor)` called from `comment_service.add_comment` after persisting the Comment, audience `{card.assignee_id} ∪ {distinct earlier commenters}` minus the comment's author; `notify_card_assigned(card, assignee_id, actor)` called from `card_service.update_card` when `assignee_id` changes to a non-null User different from `actor`; `notify_board_invite(board, invited_user, actor)` called from `membership_service.invite_member` after creating the BoardMembership; each builds one persisted `message` string at call time and inserts one `Notification` row per recipient within the same transaction as the triggering write
    - _Requirements: 17.1, 17.2, 17.3, 17.6_
    - _Design: Notifications (Requirement 17) → Event-driven generation_

  - [x] 24.5 Implement `notifications` routes and register the blueprint
    - `app/blueprints/notifications/routes.py`: `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/<notification_id>/read`, `PATCH /api/notifications/read-all`, all `@token_required`
    - _Requirements: 17.7, 17.8, 17.9, 17.10_
    - _Design: Notifications (Requirement 17)_

  - [x] 24.6 Implement time-based scanning and the `flask scan-notifications` CLI command
    - `app/jobs/notification_scan.py`: `scan_due_and_stale_cards()` iterating Cards with a non-null `assignee_id` whose `due_date` is today-or-earlier (`card_due_soon`) or whose `compute_staleness` (Task 13.2) is `true` (`card_stale`); `_notify_once_per_day(card, type_, user_id)` skips creating a Notification when one of that `type`/`card_id`/`user_id` already exists with `created_at` on today's calendar date; register as a `flask scan-notifications` CLI command for an external scheduler to invoke
    - _Requirements: 17.4, 17.5_
    - _Design: Notifications (Requirement 17) → Time-based generation_

  - [ ]* 24.7 Write property test for Property 35: notification audience correctness
    - **Property 35: Notification audience correctness** — for any Comment added to a Card, a Notification is created for a User if and only if that User is the Card's Assignee or has authored an earlier Comment on that Card, and that User is not the Comment's own author; for any Card assignment, a Notification is created for the newly assigned User if and only if that User differs from the User who made the assignment
    - **Validates: Requirements 17.1, 17.2**

  - [ ]* 24.8 Write property test for Property 36: notification ownership scoping
    - **Property 36: Notification ownership scoping** — for any two distinct Users, a Notification listing, unread-count, or mark-as-read request made by one of them never returns, counts, or mutates a Notification whose `user_id` belongs to the other
    - **Validates: Requirements 17.7, 17.8, 17.9, 17.10**

  - [ ]* 24.9 Write property test for Property 37: time-based Notification dedupe
    - **Property 37: Time-based Notification dedupe** — for any Card that has an Assignee and remains due-or-overdue, or remains Stale, across multiple scans of `scan_due_and_stale_cards` within the same calendar day, at most one `card_due_soon` and at most one `card_stale` Notification exists for that Card for that day, regardless of how many times the scan runs
    - **Validates: Requirements 17.4, 17.5**

  - [ ]* 24.10 Write unit test for the once-per-day scan boundary
    - Run `flask scan-notifications` twice within the same mocked "today" against the same due/Stale Card and verify exactly one `card_due_soon` and one `card_stale` Notification exist in total, not two of each
    - _Requirements: 17.4, 17.5_

  - [ ]* 24.11 Write integration test for Notification survival after referenced-resource deletion
    - Delete a Card that has an existing `comment_added`/`card_assigned` Notification and verify, end-to-end through `DELETE .../cards/<card_id>` followed by `GET /api/notifications`, that the Notification's row and `message` are intact with `card_id` now `NULL`
    - _Requirements: 17.11_

  - [ ]* 24.12 Write integration test for membership-removal assignee-clearing atomicity
    - `membership_service.remove_member` on a User who is the Assignee of two Cards on that Board clears both Cards' `assignee_id` within the same transaction as the membership removal, including a forced-failure rollback case alongside the existing R6.2/R8.2 atomicity tests
    - _Requirements: 16.6_

- [ ] 25. Final checkpoint - ensure the full test suite passes
  - Ensure all tests pass, ask the user if questions arise.
  - Resolved 2026-11-18: full suite (79 tests, including the 5 new password-change tests) passes, prior to Requirements 16 and 17 (Tasks 23-24) being added to this plan.
  - Resolved 2026-11-21: Tasks 23.1-23.5 and 24.1-24.6 (every non-optional subtask) implemented — `cards.assignee_id` column + `fk_cards_assignee_id_users`/`idx_cards_assignee_id`, `InvalidAssigneeException`/`require_board_membership`, `UpdateCardSchema`/`card_service.update_card` assignee handling, `CardResponseSchema`/`CardSummarySchema` `assignee_id`, `membership_service.remove_member`'s assignee-clearing; the `notifications` table/model, `NotificationResponseSchema`, `notification_service` (list/unread-count/mark-read/mark-all-read + `notify_comment_added`/`notify_card_assigned`/`notify_board_invite` wired into `comment_service.add_comment`/`card_service.update_card`/`membership_service.invite_member`), the 4 `/api/notifications...` routes, and `app/jobs/notification_scan.py` + the `flask scan-notifications` CLI command. Migration `b7f5f39d2bf0` generated via `flask db migrate`, hand-fixed to name the new FK constraint (`fk_cards_assignee_id_users`) so its `downgrade()` doesn't fail on an unnamed-constraint drop, and applied to the dev DB (`flask db upgrade`); the test DB builds its schema from the models directly (`conftest.py`'s `db.create_all()`), so no separate migration run was needed there. Full suite (88 tests, unchanged — no optional tests were added this round, per the user's explicit "not include optional tasks" instruction) still passes. New behavior was additionally smoke-tested directly against the app factory in a throwaway script (not committed): non-member assignment rejected (`INVALID_ASSIGNEE`), successful assignment notifies the assignee exactly once (no duplicate on a no-op reassignment), comment notifications reach the assignee and earlier commenters but never the commenting user themself, membership removal clears the Card's `assignee_id`, Notification listing/unread-count/mark-read/mark-all-read are correctly scoped per-user (cross-user `mark_read` raises `NotificationNotFoundException`), and `flask scan-notifications`-equivalent `scan_due_and_stale_cards()` creates exactly one `card_due_soon` Notification per Card per day even when run twice. Tasks 23.6-23.8 and 24.7-24.12 (property/unit/integration tests) remain unchecked by the user's own request — optional tasks are explicitly out of scope for this round.

- [x] 26. Implement Global Search (Requirement 18)
  - [x] 26.1 Implement `SearchQuerySchema` and the nested `*SearchResultSchema` family
    - `app/blueprints/search/schema.py`: `SearchQuerySchema` (`q`, 1-100 chars after a server-side `.strip()`); `BoardSearchResultSchema`, `ColumnSearchResultSchema`, `CardSearchResultSchema`, `CommentSearchResultSchema`; `SearchResultSchema` nesting `boards`/`columns`/`cards`/`comments` arrays
    - _Requirements: 18.2, 18.3, 18.4, 18.7_
    - _Design: `search` blueprint — Search_Service_

  - [x] 26.2 Implement `search_service.search`
    - `app/blueprints/search/service.py`: four `ilike`-based queries (Board/Column/Card/Comment), each filtered to `board_id IN member_board_ids` (directly, or via a join through `columns` for Card/Comment) before the text match runs, each capped at 20 rows and ordered by `created_at` descending
    - _Requirements: 18.1, 18.5, 18.6, 18.8, 18.9_
    - _Design: `search` blueprint — Search_Service_

  - [x] 26.3 Implement the `search` route, register the blueprint, and register its schemas with the OpenAPI spec
    - `app/blueprints/search/routes.py`: `GET /api/search`, `@token_required`, loads `SearchQuerySchema` from query params, calls `search_service.search`, dumps the result via `SearchResultSchema`; register the blueprint on the app factory from Task 1.1; add its schemas and path operation to `app/openapi.py` (Task 20.1) so `/api/openapi.json` documents it, per Requirement 14.1's enumeration (now including Search_Service)
    - _Requirements: 18.1, 18.7, 14.1_
    - _Design: `search` blueprint — Search_Service; Components and Interfaces → API documentation (OpenAPI/Swagger)_
    - Resolved 2026-11-23: implemented exactly as designed, plus `_ilike_pattern` escaping `%`/`_`/`\` so a literal query character is never treated as a LIKE wildcard (a small correctness addition beyond the design's own pseudocode, not a behavior change to any Requirement). Verified `GET /api/openapi.json` includes a `/api/search` path with a `get` operation.

  - [ ]* 26.4 Write property test for Property 38: search authorization scoping
    - **Property 38: Search authorization scoping** — for any search query and any User, every returned Board, Column, Card, and Comment belongs to a Board on which that User holds a BoardMembership; no result from a Board the User cannot access is ever returned, regardless of whether it matches the query
    - **Validates: Requirements 18.1, 18.5**
    - Partially covered by a plain (non-Hypothesis) integration test — `tests/blueprints/search/test_routes.py::test_search_excludes_boards_the_user_is_not_a_member_of` — added alongside Tasks 26.1-26.3; the full Hypothesis property test remains optional/unchecked.

  - [ ]* 26.5 Write property test for request validation and per-type result limits
    - For any query missing, empty/whitespace-only after trimming, or exceeding 100 characters, the request is rejected with a validation error; for any query matching more than 20 rows of a given resource type, exactly 20 are returned, ordered by `created_at` descending
    - _Requirements: 18.6, 18.7_
    - Validation-bound half covered by plain integration tests (`test_search_rejects_missing_query`/`_whitespace_only_query`/`_over_length_query`); the 20-result-limit/ordering half is not yet tested and remains optional/unchecked.

  - [ ]* 26.6 Write integration test verifying matching is scoped to each resource's documented field
    - A Card whose `description` (not `title`) matches the query is not returned as a Card result; an Attachment's `filename` matching the query produces no result of any kind, confirming Requirement 18.8's matched-field scope
    - _Requirements: 18.8_
    - Card/description half covered by `test_search_card_matches_only_title_not_description`; the Attachment/filename half is not yet tested and remains optional/unchecked.

- [x] 27. Checkpoint - ensure Global Search integrates with existing authorization and the full test suite
  - Ensure all tests pass, ask the user if questions arise.
  - Resolved 2026-11-23: full suite (96 tests — the pre-existing 88 plus 8 new `tests/blueprints/search/test_routes.py` tests covering scoping, location-context shape, case-insensitivity, the title/description matched-field boundary, and validation errors) passes. `/api/search` confirmed registered on the live app factory and documented in `/api/openapi.json`.

- [x] 28. Implement the Board-detail `due_date` field (Requirement 3.10)
  - [x] 28.1 Add `due_date` to `CardSummarySchema`
    - `app/blueprints/boards/schema.py`: dump-only `due_date = fields.Date(...)` field, serialized the same way `assignee_id` already is (Task 23.4) — no `board_service.get_board` change needed, since `due_date` is already a real `Card` column the ORM object already carries
    - _Requirements: 3.10_
    - _Design: `boards` blueprint table (R3.10 row)_
    - Resolved 2026-11-24: implemented exactly as designed. Extended `tests/blueprints/boards/test_routes.py::test_get_board_returns_nested_version_staleness_label_and_comment_fields` to create its Card with a `due_date` and assert `dumped_card["due_date"] == "2026-12-01"`. Full suite (104 tests) passes.

  - [ ]* 28.2 Write property test for Property 29-style coverage of `due_date` on the Board-detail response
    - For any Card with a non-null `due_date`, the nested Card summary on `GET /api/boards/<board_id>` includes that same `due_date`; for a Card with a null `due_date`, the field is present and `null`
    - _Requirements: 3.10_
    - Not yet written; the plain integration assertion added in Task 28.1 covers the non-null case only.

- [ ] 29. Implement Due Date Reminder (Requirement 19)
  - Not started — `requirements.md`/`design.md` for Requirement 19 (`reminder_lead_time_days` column, `card_due_reminder` Notification) were added design-only in CHANGELOG V13; no migration, model, schema, service, or job code exists yet.

- [x] 30. Implement Board Analytics (Requirement 20)
  - [x] 30.1 Add `columns.is_done_column` column and migration
    - `app/models/column.py`: `is_done_column` (`BOOLEAN NOT NULL DEFAULT false`); migration adding the column plus the `uq_columns_board_id_done_column UNIQUE (board_id) WHERE (is_done_column)` partial unique index enforcing at most one Done_Column per Board at the database layer
    - _Requirements: 20.8, 20.9_
    - _Design: Data Models → `columns`_
    - Resolved 2026-11-27: implemented exactly as designed. Migration `1f898b21a483` generated by hand (following the `b7f5f39d2bf0` template) and applied to the dev database via `flask db upgrade`; verified via `psql`'s `\d columns` that the partial unique index and `NOT NULL DEFAULT false` column exist. The test database needs no separate migration run (`conftest.py`'s `db.create_all()` builds it from the models directly).

  - [x] 30.2 Implement `BoardAnalyticsResponseSchema` and its nested schemas
    - `app/blueprints/analytics/schema.py`: `ColumnCardCountSchema` (`column_id`, `name`, `card_count`); `MemberActivitySchema` (`user_id`, `name`, `cards_created`, `cards_updated`, `comments_authored`); `BoardAnalyticsResponseSchema` nesting `columns` (list of `ColumnCardCountSchema`), `completed_this_week` (int), and `member_activity` (list of `MemberActivitySchema`); also added `SetDoneColumnSchema` (`column_id`, required UUID) for the done-column PATCH body
    - _Requirements: 20.1, 20.2, 20.4, 20.5_
    - _Design: `analytics` blueprint — Analytics_Service_
    - Resolved 2026-11-27: implemented exactly as designed.

  - [x] 30.3 Implement `analytics_service.get_board_analytics`
    - `app/blueprints/analytics/service.py`: resolves the Board first (`BoardNotFoundException`, R20.7), then `require_role(current_user, board_id, "viewer")` (R20.6); per-Column Card counts via one grouped `COUNT` query joined through `columns`; `completed_this_week` via the Board's `is_done_column` Column (or `0` when none exists) filtered to `column_entered_at >= now() - 168h`; per-member `cards_created`/`cards_updated`/`comments_authored` via three grouped `COUNT` queries joined through `columns`, each filtered to the same rolling 168-hour This_Week window, zipped against every current BoardMembership so a member with all-zero activity is still included
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7, 20.12_
    - _Design: `analytics` blueprint — Analytics_Service_
    - Resolved 2026-11-27: implemented exactly as designed.

  - [x] 30.4 Implement `analytics_service.set_done_column` and `clear_done_column`
    - `app/blueprints/analytics/service.py`: `set_done_column(board_id, column_id, current_user)` resolves `column_id` against `board_id` first (`ColumnNotFoundException`, which also covers a nonexistent `board_id`), requires `member`, then within one transaction clears `is_done_column` on every other Column on the Board and sets it on the designated one; `clear_done_column(board_id, current_user)` resolves the Board first (`BoardNotFoundException`, R20.7 — it has no narrower resource to resolve against), requires `member`, and sets `is_done_column = false` on whichever Column currently holds it (a no-op, not an error, when none does)
    - _Requirements: 20.8, 20.9, 20.10, 20.11_
    - _Design: `analytics` blueprint — Analytics_Service_
    - Resolved 2026-11-27: implemented as designed, with one correction to the design's own pseudocode (not a behavior change): `set_done_column` resolves the Column *before* calling `require_role`, matching Requirement 12.2's "not-found before authorization" ordering used by every other mutating service — the design.md code block had briefly shown the opposite order; fixed there too.

  - [x] 30.5 Implement `analytics` routes, register the blueprint, and register its schemas with the OpenAPI spec
    - `app/blueprints/analytics/routes.py`: `GET /api/boards/<board_id>/analytics`, `PATCH /api/boards/<board_id>/done-column` (body: `column_id`), `DELETE /api/boards/<board_id>/done-column`, all `@token_required`; registered on the app factory under `/api/boards` (Task 1.1); `BoardAnalyticsResponseSchema`/`SetDoneColumnSchema` and the three path operations added to `app/openapi.py`, per Requirement 14.1's enumeration (now including Analytics_Service). Also added `is_done_column` as a dump-only field on the existing `ColumnResponseSchema` (`columns` blueprint) so the PATCH/GET responses can show the effect of designating a Column.
    - _Requirements: 20.1, 20.6, 20.7, 20.8, 20.9, 20.10, 20.11, 14.1_
    - _Design: `analytics` blueprint — Analytics_Service; Components and Interfaces → API documentation (OpenAPI/Swagger)_
    - Resolved 2026-11-27: implemented exactly as designed. Verified `GET /api/openapi.json` includes `/api/boards/{board_id}/analytics` (get) and `/api/boards/{board_id}/done-column` (patch, delete).

  - [ ]* 30.6 Write property test for Property 40: Done-Column singleton invariant
    - **Property 40: Done-Column singleton invariant** — for any Board, at most one Column has `is_done_column = true` at any time; designating a different Column as Done_Column results in exactly that Column holding the flag afterward, with the previous holder's flag cleared
    - **Validates: Requirements 20.8, 20.9**
    - Partially covered by a plain (non-Hypothesis) integration test — `tests/blueprints/analytics/test_routes.py::test_set_done_column_designates_column_and_clears_previous`; the full Hypothesis property test remains optional/unchecked.

  - [ ]* 30.7 Write property test for Property 41: analytics aggregation accuracy
    - **Property 41: Analytics aggregation accuracy** — for any Board, the returned per-Column Card counts equal the Board's actual counts; for any Board member, the returned `cards_created`/`cards_updated`/`comments_authored` equal that User's actual activity on that Board within This_Week, with every current member represented exactly once, including all-zero members
    - **Validates: Requirements 20.1, 20.4, 20.5**
    - Partially covered by plain integration tests (`test_get_analytics_returns_per_column_card_counts`, `test_get_analytics_member_activity_includes_every_member`, `test_get_analytics_member_activity_excludes_activity_outside_this_week`, `test_get_analytics_member_activity_counts_updates_as_well_as_creation`); the full Hypothesis property test remains optional/unchecked.

  - [x] 30.8 Write unit test for the no-Done_Column boundary
    - A Board with no Column flagged as its Done_Column returns a `completed_this_week` count of `0` rather than an error
    - _Requirements: 20.3_
    - Resolved 2026-11-27: `tests/blueprints/analytics/test_routes.py::test_get_analytics_completed_this_week_is_zero_without_done_column`.

  - [x] 30.9 Write unit test for Done_Column reassignment
    - Designating a Column as a Board's Done_Column when a different Column already holds the flag leaves exactly the newly designated Column flagged afterward, and the previously designated Column's flag cleared
    - _Requirements: 20.8_
    - Resolved 2026-11-27: `tests/blueprints/analytics/test_routes.py::test_set_done_column_designates_column_and_clears_previous`.

- [x] 31. Checkpoint - ensure Board Analytics integrates with existing authorization and the full test suite
  - Ensure all tests pass, ask the user if questions arise.
  - Resolved 2026-11-27: full suite (118 tests — the pre-existing 104 plus 14 new `tests/blueprints/analytics/test_routes.py` tests covering per-column counts, the completed-this-week window and its no-Done_Column/reassignment boundaries, member-activity scoping (including the all-zero-member and outside-the-window cases), forbidden/not-found/unauthenticated cases, and the done-column set/clear endpoints) passes. `/api/boards/<board_id>/analytics` and `/api/boards/<board_id>/done-column` confirmed registered on the live app factory and documented in `/api/openapi.json`. Migration `1f898b21a483` applied to the dev database.

- [x] 32. Implement User Profile (Requirement 21)
  - [x] 32.1 Implement `UpdateProfileSchema` and `get_profile`/`update_profile` service functions
    - `app/blueprints/users/schema.py`: `UpdateProfileSchema` (`name` required `Length(1, 100)` + not-blank, matching `RegisterSchema.name`; `email` required `Length(1, 254)` + `Email()`, matching `RegisterSchema.email`). `app/blueprints/users/service.py`: `get_profile(user)` (pass-through, no query); `update_profile(user, data)` checks `data["email"]` case-insensitively against every other User (`User.email == data["email"]` excluding `user.id`), raises `EmailAlreadyRegisteredException` on a match, otherwise sets `user.name`/`user.email` and commits — never reads or writes `password_hash`
    - _Requirements: 21.1, 21.2, 21.3, 21.5_
    - _Design: `users` blueprint — Auth_Service → Profile (R21); Error Handling_
    - Resolved 2026-11-27: implemented exactly as designed, including the `IntegrityError` race fallback already used by `register_user`.

  - [x] 32.2 Implement `profile_bp` with `GET`/`PATCH /api/users/me`, register the blueprint, and register its schema with the OpenAPI spec
    - `app/blueprints/users/routes.py`: new `profile_bp = Blueprint("profile", __name__)` with `@profile_bp.get("/me")` and `@profile_bp.patch("/me")`, both `@token_required`, using `g.current_user` and the existing `UserResponseSchema` for the response; `app/__init__.py`: `app.register_blueprint(profile_bp, url_prefix="/api/users")`; `app/openapi.py`: `UpdateProfileSchema` added to `_SCHEMAS` and the two new path operations added to `_VIEWS`, per Requirement 14.1 (Auth_Service already enumerated — no change to that list)
    - _Requirements: 21.1, 21.2, 21.6_
    - _Design: `users` blueprint — Auth_Service → Profile (R21)_
    - Resolved 2026-11-27: implemented exactly as designed. Verified `GET /api/openapi.json` includes `/api/users/me` (get, patch).

  - [x] 32.3 Write route tests for the profile endpoints
    - `tests/blueprints/users/test_routes.py`: `GET /api/users/me` returns own profile with no `password`/`password_hash` key (R21.1); `PATCH` success updates name and email (R21.2); re-submitting the User's own current email with a new name succeeds (R21.3 self-exclusion); submitting another User's existing email returns 409 and leaves the row unchanged (R21.3); missing/empty/over-length name and missing/malformed/over-length email each return 400 identifying the field (R21.4); no token returns 401 on both routes (R21.6)
    - _Requirements: 21.1, 21.2, 21.3, 21.4, 21.6_
    - Resolved 2026-11-27: 9 new tests added, all passing.

- [x] 33. Checkpoint - ensure User Profile integrates with existing authorization and the full test suite
  - Ensure all tests pass, ask the user if questions arise.
  - Resolved 2026-11-27: full suite passes (see Task 37's final count).

- [x] 34. Implement Notification List Pagination (Requirements 17.12, 17.13)
  - [x] 34.1 Add `NotificationListQuerySchema` and update `list_notifications`
    - `app/blueprints/notifications/schema.py`: `NotificationListQuerySchema` (`page` optional positive integer, default 1; `per_page` optional positive integer, default 20, max 100). `app/blueprints/notifications/service.py`: `list_notifications(user, page, per_page)` replaces the current no-argument signature — one `COUNT` query plus one `OFFSET`/`LIMIT` query, both scoped to `user.id` and ordered newest-first (unchanged from R17.7), returning `(items, total)`
    - _Requirements: 17.12, 17.13_
    - _Design: Notifications (Requirement 17) → Pagination_
    - Resolved 2026-11-27: implemented exactly as designed, with `load_default` (not `strict=True`, unlike `MoveCardSchema.target_position`) on both fields, since query-string values always arrive as plain strings.

  - [x] 34.2 Update the `GET /api/notifications` route and its OpenAPI registration
    - `app/blueprints/notifications/routes.py`: load `NotificationListQuerySchema` from `request.args`, call the updated `list_notifications`, compute `total_pages = ceil(total / per_page)` (`0` when `total == 0`), and return `{"items": [...], "pagination": {"page", "per_page", "total", "total_pages"}}` as `data` instead of a bare array; `app/openapi.py`: add `page`/`per_page` as documented query parameters on this path operation
    - _Requirements: 17.12_
    - _Design: Notifications (Requirement 17) → Pagination_
    - Resolved 2026-11-27: implemented as designed. One fix found while verifying the OpenAPI build: the route docstring's YAML response `description` originally quoted the `{"items": ..., "pagination": ...}` shape with literal `"key":` pairs, which `apispec`'s YAML parser read as a nested mapping and failed to load — reworded to prose with no embedded `: ` pairs. No `NotificationListQuerySchema`/response schema was added to `app/openapi.py`'s `_SCHEMAS`, matching the existing `search` blueprint's precedent of hand-declaring query parameters in the docstring rather than registering a query-schema component.

  - [x] 34.3 Write route tests for pagination
    - `tests/blueprints/notifications/test_routes.py` (new): a User with more Notifications than one page gets the correct slice and `pagination` metadata on page 2; omitting both query parameters defaults to `page=1`/`per_page=20`; an empty list returns `total_pages: 0`; `page=0`, a non-integer `per_page`, and `per_page=101` each return 400; a Notification belonging to a different User is excluded; no token returns 401
    - _Requirements: 17.12, 17.13_
    - Resolved 2026-11-27: 7 new tests added (Notifications were inserted directly via the `session` fixture rather than through the event-driven triggers, since this file exercises only the list endpoint's pagination), all passing.

- [x] 35. Checkpoint - ensure Notification List Pagination integrates with the existing test suite
  - Ensure all tests pass, ask the user if questions arise.
  - Resolved 2026-11-27: full suite passes (see Task 37's final count).

- [x] 36. Implement My Tasks Listing (Requirement 22)
  - [x] 36.1 Implement `MyTaskCardSchema`
    - `app/blueprints/cards/schema.py`: `MyTaskCardSchema` extends the existing `CardSummarySchema` (R3.10, imported from `app/blueprints/boards/schema.py`) with dump-only `board_id` and `board_name`
    - _Requirements: 22.2_
    - _Design: My Tasks Listing (Requirement 22)_
    - Resolved 2026-11-27: implemented exactly as designed.

  - [x] 36.2 Implement `card_service.list_my_cards`
    - `app/blueprints/cards/service.py`: `list_my_cards(user)` queries `Card` joined through `Column` to `Board`, filtered to `Card.assignee_id == user.id`, ordered by `due_date` ascending with nulls last; no membership re-check needed (R16.6 already guarantees an Assignee is always a current Board member)
    - _Requirements: 22.1, 22.3, 22.4_
    - _Design: My Tasks Listing (Requirement 22)_
    - Resolved 2026-11-27: implemented exactly as designed, using `Card.due_date.asc().nullslast()`.

  - [x] 36.3 Implement `my_cards_bp` with `GET /api/cards/mine`, register the blueprint, and register its schema with the OpenAPI spec
    - `app/blueprints/cards/routes.py`: new `my_cards_bp = Blueprint("my_cards", __name__)` with `@my_cards_bp.get("/mine")`, `@token_required`, dumping the result with `MyTaskCardSchema(many=True)`; `app/__init__.py`: `app.register_blueprint(my_cards_bp, url_prefix="/api/cards")`; `app/openapi.py`: `MyTaskCardSchema` added to `_SCHEMAS` and the new path operation added to `_VIEWS`
    - _Requirements: 22.1, 22.2, 22.5_
    - _Design: My Tasks Listing (Requirement 22)_
    - Resolved 2026-11-27: implemented exactly as designed. Verified `GET /api/openapi.json` includes `/api/cards/mine` (get).

  - [x] 36.4 Write route tests for My Tasks
    - `tests/blueprints/cards/test_routes.py` (new): a User assigned Cards on two different Boards gets both with correct `board_id`/`board_name` (R22.1, R22.2); a User with no assigned Cards gets `[]` (R22.4); due-date ordering with nulls last (R22.3); a Card assigned to someone else is excluded, and visible instead from that other User's own request (R22.1 negative/positive pair); no token returns 401 (R22.5)
    - _Requirements: 22.1, 22.2, 22.3, 22.4, 22.5_
    - Resolved 2026-11-27: 5 new tests added, all passing. The "excludes cards assigned to others" test invites the second User to the Board first (`POST /api/boards/<id>/members`), since an assignment target must hold a BoardMembership (R16.4) before it can be assigned.

- [x] 37. Checkpoint - ensure My Tasks Listing integrates with existing authorization and the full test suite
  - Ensure all tests pass, ask the user if questions arise.
  - Resolved 2026-11-27: full suite (139 tests — the pre-existing 118 plus 9 new `tests/blueprints/users/test_routes.py` profile tests, 7 new `tests/blueprints/notifications/test_routes.py` pagination tests, and 5 new `tests/blueprints/cards/test_routes.py` My Tasks tests) passes. `/api/users/me` (get, patch) and `/api/cards/mine` (get) confirmed registered on the live app factory and documented in `/api/openapi.json`; `GET /api/notifications` confirmed returning the new `items`/`pagination` envelope. No migration was needed for Tasks 32/34/36 — none of the three add a database column.

- [x] 38. Split the `auth` blueprint out of `users` (Requirements 1, 2)
  - [x] 38.1 Create `app/blueprints/auth/` and move registration/login
    - New `app/blueprints/auth/__init__.py` (empty, matching every other blueprint package). `app/blueprints/auth/schema.py`: `RegisterSchema`/`LoginSchema` moved from `app/blueprints/users/schema.py` unchanged. `app/blueprints/auth/service.py`: `register_user`/`login_user` moved from `app/blueprints/users/service.py` unchanged. `app/blueprints/auth/routes.py`: new `auth_bp = Blueprint("auth", __name__)` with `@auth_bp.post("/register")`/`@auth_bp.post("/login")` moved from `users_bp`, both dumping with `UserResponseSchema` imported from `app.blueprints.users.schema` — the canonical User-representation schema stays defined once there, next to `get_profile`/`update_profile`, per `cards/schema.py`'s existing precedent of importing `boards/schema.py`'s `CardSummarySchema` across blueprints
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.4_
    - _Design: `auth` blueprint — Auth_Service_
    - Resolved 2026-11-30: implemented exactly as designed.

  - [x] 38.2 Move `PATCH /password` to the `/api/users` prefix; register `auth_bp`
    - `app/blueprints/users/routes.py`: `register`/`login` removed; `users_bp` now only serves `change_password`. `app/__init__.py`: import and register the new `auth_bp` at `url_prefix="/api/auth"`, and change `users_bp`'s own registration from `url_prefix="/api/auth"` to `url_prefix="/api/users"` — so `change_password` moves from `PATCH /api/auth/password` to `PATCH /api/users/password`, per the user's explicit instruction that `users_bp`/`profile_bp` both belong under `/api/users`. `app/openapi.py`: `register`/`login` imported from `app.blueprints.auth.routes` instead of `app.blueprints.users.routes`; `RegisterSchema`/`LoginSchema` imported from `app.blueprints.auth.schema`
    - _Requirements: 1.1, 2.1, 15.1_
    - _Design: `auth` blueprint — Auth_Service; `users` blueprint — Auth_Service_
    - Resolved 2026-11-30: implemented exactly as designed. Also updated `frontend/hooks/useAuth.ts`'s `changePassword` call from `/api/auth/password` to `/api/users/password`, since the frontend is a live consumer of this endpoint — see `task-management-frontend`'s own CHANGELOG for the paired frontend-side entry.

  - [x] 38.3 Update tests for the new blueprint split
    - `tests/blueprints/users/test_routes.py`: every `PATCH "/api/auth/password"` call updated to `PATCH "/api/users/password"`; module docstring updated to describe the new `auth`/`users` split. No dedicated route tests existed for `register`/`login` before this round (out of scope, unchanged by this split), so none needed moving.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.4, 15.1, 15.2, 15.3, 15.4, 15.5_
    - Resolved 2026-11-30: full suite passes (see Task 39).

- [x] 39. Checkpoint - ensure the `auth`/`users` blueprint split integrates with existing authorization and the full test suite
  - Ensure all tests pass, ask the user if questions arise.
  - Resolved 2026-11-30: full suite (145 tests, unchanged in count — this round moves and renames routes, it adds no new tests) passes. `POST /api/auth/register`, `POST /api/auth/login`, and `PATCH /api/users/password` confirmed registered on the live app factory and documented in `/api/openapi.json`.

## Notes

- Tasks marked with `*` are optional (tests) and can be skipped for a faster MVP; core implementation tasks are never marked optional.
- Task 26 (Global Search) implements Requirement 18, whose requirements.md/design.md were added in the same round as this task (no prior design-only round for this Requirement, unlike Requirements 16-17/Tasks 23-24).
- Property-based tests use Hypothesis, run a minimum of 100 examples, and are each tagged `# Feature: task-management-backend, Property N: <title>` per the design's Testing Strategy.
- Every mutating service in Tasks 6-17 resolves the target resource against its stated path parent before calling `require_role` (Task 4.2), so not-found precedes authorization per Requirement 12.2 and Property 27.
- Checkpoints ensure incremental validation before moving to the next blueprint or cross-cutting concern.
- Tasks 23-24 (Card Assignment, Notifications) implement Requirements 16-17, whose requirements.md/design.md were added in CHANGELOG V7 with tasks.md deliberately left un-updated at that time, per explicit user request to stop at spec and design for that round.
- Task 30 (Board Analytics) implements Requirement 20, whose requirements.md and design.md were added in separate CHANGELOG V15 steps before this task list, the same two-step split Requirements 16-17 used (Tasks 23-24) rather than Requirement 18's single-round split (Task 26).
- Tasks 28 and 29 are intentionally absent from the Task Dependency Graph below (added after the graph was last regenerated); Task 30's waves continue numbering from the graph's existing last wave (43) rather than backfilling 28-29.
- Task 32 (User Profile) implements Requirement 21, added directly to requirements.md/design.md/tasks.md in one round (CHANGELOG V18), the same single-round shape Requirement 15 (Password Change) used rather than Requirement 20's two-step split.
- Task 34 (Notification List Pagination) implements Requirements 17.12-17.13, added to the existing Requirement 17 directly in requirements.md/design.md/tasks.md in one round (CHANGELOG V19) — an extension of an already-implemented blueprint (Task 24), so it gets its own new task number rather than being inserted into Task 24's now-completed subtasks, the same pattern Task 28 used for Requirement 3.10 against the already-completed Task 8.
- Task 36 (My Tasks Listing) implements Requirement 22, added directly to requirements.md/design.md/tasks.md in one round (CHANGELOG V20). It extends the `cards` blueprint (Task 13) with a second Blueprint object (`my_cards_bp`) rather than a new feature directory, the same pattern Task 32 (`profile_bp`) used inside `users/`.
- Task 38 (split `auth` out of `users`) is a file-structure change per `backend.md` §1 (VIOLATIONS.md's `auth`/`users` entry), added and resolved in the same round (CHANGELOG V24) — no requirements.md change, since requirements.md's Introduction explicitly excludes file structure from its scope. It moves `register_user`/`login_user` (Task 6) into a new `app/blueprints/auth/` directory and relocates `change_password` (Task 21) from `/api/auth/password` to `/api/users/password`, with a paired frontend change (`task-management-frontend` CHANGELOG) to keep the live app working.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "1.4"] },
    { "id": 2, "tasks": ["1.5", "2.1"] },
    { "id": 3, "tasks": ["2.2"] },
    { "id": 4, "tasks": ["2.3", "2.4", "2.5"] },
    { "id": 5, "tasks": ["2.6"] },
    { "id": 6, "tasks": ["2.7", "2.8", "2.9"] },
    { "id": 7, "tasks": ["4.1", "4.2"] },
    { "id": 8, "tasks": ["4.3", "4.4", "4.5", "4.6", "4.7"] },
    { "id": 9, "tasks": ["6.1", "8.1", "9.1", "11.1"] },
    { "id": 10, "tasks": ["6.2", "8.2", "11.2"] },
    { "id": 11, "tasks": ["6.3", "8.3", "11.3", "9.2"] },
    { "id": 12, "tasks": ["11.4", "9.3", "6.4", "6.5", "6.6", "6.7", "6.8", "6.9", "8.4"] },
    { "id": 13, "tasks": ["11.5", "9.4", "9.5", "9.6", "9.7"] },
    { "id": 14, "tasks": ["13.1"] },
    { "id": 15, "tasks": ["13.2"] },
    { "id": 16, "tasks": ["13.3"] },
    { "id": 17, "tasks": ["13.4"] },
    { "id": 18, "tasks": ["13.5", "13.6", "13.7", "13.8", "13.9", "13.10", "13.11", "13.12"] },
    { "id": 19, "tasks": ["15.1", "16.1", "17.1"] },
    { "id": 20, "tasks": ["15.2", "16.2", "17.2"] },
    { "id": 21, "tasks": ["15.3", "16.3", "17.3"] },
    { "id": 22, "tasks": ["15.4", "15.5", "16.4", "17.4", "17.5", "17.6", "17.7"] },
    { "id": 23, "tasks": ["19.1", "19.2", "19.3", "19.4", "19.5", "19.6"] },
    { "id": 24, "tasks": ["20.1"] },
    { "id": 25, "tasks": ["20.2"] },
    { "id": 26, "tasks": ["20.3", "20.4"] },
    { "id": 27, "tasks": ["21.1"] },
    { "id": 28, "tasks": ["21.2"] },
    { "id": 29, "tasks": ["21.3"] },
    { "id": 30, "tasks": ["23.1", "23.2"] },
    { "id": 31, "tasks": ["23.3"] },
    { "id": 32, "tasks": ["23.4", "23.5"] },
    { "id": 33, "tasks": ["23.6", "23.7", "23.8"] },
    { "id": 34, "tasks": ["24.1"] },
    { "id": 35, "tasks": ["24.2"] },
    { "id": 36, "tasks": ["24.3"] },
    { "id": 37, "tasks": ["24.4", "24.5", "24.6"] },
    { "id": 38, "tasks": ["24.7", "24.8", "24.9", "24.10", "24.11", "24.12"] },
    { "id": 39, "tasks": ["26.1"] },
    { "id": 40, "tasks": ["26.2"] },
    { "id": 41, "tasks": ["26.3"] },
    { "id": 42, "tasks": ["26.4", "26.5", "26.6"] },
    { "id": 43, "tasks": ["27"] },
    { "id": 44, "tasks": ["30.1"] },
    { "id": 45, "tasks": ["30.2"] },
    { "id": 46, "tasks": ["30.3"] },
    { "id": 47, "tasks": ["30.4"] },
    { "id": 48, "tasks": ["30.5"] },
    { "id": 49, "tasks": ["30.6", "30.7", "30.8", "30.9"] },
    { "id": 50, "tasks": ["31"] },
    { "id": 51, "tasks": ["32.1"] },
    { "id": 52, "tasks": ["32.2"] },
    { "id": 53, "tasks": ["32.3"] },
    { "id": 54, "tasks": ["33"] },
    { "id": 55, "tasks": ["34.1"] },
    { "id": 56, "tasks": ["34.2"] },
    { "id": 57, "tasks": ["34.3"] },
    { "id": 58, "tasks": ["35"] },
    { "id": 59, "tasks": ["36.1"] },
    { "id": 60, "tasks": ["36.2"] },
    { "id": 61, "tasks": ["36.3"] },
    { "id": 62, "tasks": ["36.4"] },
    { "id": 63, "tasks": ["37"] },
    { "id": 64, "tasks": ["38.1"] },
    { "id": 65, "tasks": ["38.2"] },
    { "id": 66, "tasks": ["38.3"] },
    { "id": 67, "tasks": ["39"] }
  ]
}
```
