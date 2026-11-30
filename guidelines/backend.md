---
inclusion: always
---

# Backend Guidelines — Kanban-Style Task Management App

**Technology Stack:** Flask (Backend Framework), SQLAlchemy (ORM), Marshmallow (Validation and Serialization), PyJWT (Authentication Tokens).

**Domain model:** A `User` belongs to zero or more `Board`s via `BoardMembership` (role: `owner` | `member` | `viewer`). A `Board` contains ordered `Column`s (a.k.a. lists). A `Column` contains ordered `Card`s. A `Card` may have `Label`s (many-to-many), a `Comment` thread, and an `Attachment` list. All domain rules below assume this hierarchy: **Board → Column → Card**, with `Label`, `Comment`, `Attachment`, and `BoardMembership` as satellite resources.

## 1. Blueprint Structure

- **Rule:** Organize each feature as an independent Blueprint under `app/blueprints/<feature>/`, containing `routes.py`, `service.py`, and `schema.py`.
- **Rationale:** Establishes a consistent feature structure so developers and AI agents always know where code belongs.
- **Example:**
  ```text
  app/
    blueprints/
      boards/
        routes.py
        service.py
        schema.py
      columns/
        routes.py
        service.py
        schema.py
      cards/
        routes.py
        service.py
        schema.py
      labels/
        routes.py
        service.py
        schema.py
      comments/
        routes.py
        service.py
        schema.py
      memberships/
        routes.py
        service.py
        schema.py
      users/
        routes.py
        service.py
        schema.py
    models/
    exceptions.py
  ```

- **Rule:** Route handlers must contain no more than 5 lines of executable logic, excluding decorators, blank lines, and formatting. They may only validate input, call a service, and return the response envelope.
- **Rationale:** Keeps HTTP handling minimal and business logic independently testable.
- **Example:**
  ```python
  @bp.post("/boards/<uuid:board_id>/cards")
  @token_required
  def create_card(board_id):
      data = create_card_schema.load(request.get_json())
      card = card_service.create_card(board_id, data, current_user)
      return success_response(data=card, status=201)
  ```

- **Rule:** All business logic must reside in service functions, never in route handlers or schemas.
- **Rationale:** Separates application workflows from HTTP handling and data validation.
- **Example:** Card drag-and-drop repositioning, column reordering, board membership checks, and label assignment rules belong in `service.py`.

- **Rule:** Keep database queries and transaction management within the appropriate service or data-access layer.
- **Rationale:** Prevents database operations from spreading across route handlers and maintains consistent data access.
- **Example:** A route calls `card_service.move_card()` instead of directly updating `Card.column_id` and `Card.position` itself.

- **Rule:** Schemas must handle input validation and response serialization, not business logic.
- **Rationale:** Maintains clear responsibilities between data validation, application logic, and HTTP handling.
- **Example:** `create_card_schema.load()` validates incoming card data, while `card_service.create_card()` performs the operation, including assigning the next `position` within the target column.

- **Rule:** Keep SQLAlchemy models in a shared `app/models/` directory unless an approved architecture specifies otherwise.
- **Rationale:** Prevents duplicate model definitions and establishes a consistent source of truth for database entities.
- **Example:** `app/models/card.py`, `app/models/column.py`, `app/models/board.py`, and `app/models/board_membership.py` define the core hierarchy used by every feature blueprint.

- **Rule:** Avoid circular dependencies between feature modules.
- **Rationale:** Maintains clear dependency boundaries and simplifies testing and maintenance.
- **Example:** A `cards` service may call `boards_service.get_membership_role()` for authorization, but `boards` must never import from `cards`.

## 2. Input Validation

- **Rule:** Every incoming JSON request body must be validated using a dedicated Marshmallow schema before the service is called.
- **Rationale:** Ensures invalid input never reaches business logic or database operations.
- **Example:**
  ```python
  data = create_card_schema.load(request.get_json())
  card = card_service.create_card(board_id, data, current_user)
  ```

- **Rule:** Define explicit validation constraints for every schema field, including required fields, data types, lengths, formats, and allowed values.
- **Rationale:** Ensures consistent data validation and prevents invalid application state.
- **Example:** `CreateCardSchema` validates `title` (1–255 characters), `column_id` (UUID), `description` (optional, max 10,000 characters), and `due_date` (optional ISO 8601 date); `CreateLabelSchema` validates `name` (1–50 characters) and `color` (must match an allowed hex-color enum, not freeform text).

- **Rule:** Return HTTP 400 for Marshmallow validation failures using the standard error structure.
- **Rationale:** Allows frontend applications to handle validation failures consistently.
- **Example:**
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "The request could not be validated.",
      "fields": {
        "title": ["Missing data for required field."]
      }
    }
  }
  ```

- **Rule:** Separate request validation from business-rule validation.
- **Rationale:** Schemas validate data structure while services enforce domain-specific rules.
- **Example:** Marshmallow validates that `column_id` is a UUID; the service verifies that the referenced column exists, belongs to the same board as the card, and is accessible to the current user.

- **Rule:** Validate query parameters, URL parameters, and path identifiers whenever they affect application behavior.
- **Rationale:** Prevents invalid values from bypassing JSON body validation.
- **Example:** Validate pagination parameters, UUID identifiers for `board_id`/`column_id`/`card_id`, sorting options for board activity, and filter values such as `label_id` or `assignee_id` before querying the database.

- **Rule:** Never silently ignore invalid or unexpected input.
- **Rationale:** Prevents unintended application behavior and hidden data inconsistencies.
- **Example:** Reject an unsupported `role` value on a membership invite instead of silently defaulting it to `member`.

- **Rule:** Reordering endpoints (moving a card between/within columns, reordering columns on a board) must validate the target position explicitly rather than trusting a raw index from the client.
- **Rationale:** Drag-and-drop clients can send stale or out-of-range positions due to race conditions between concurrent users; unvalidated positions corrupt ordering for the whole board.
- **Example:** `MoveCardSchema` validates `target_column_id` (UUID) and `target_position` (non-negative integer); the service clamps/recomputes position atomically within a transaction rather than trusting the client's index as an absolute insert point.

## 2a. Output Serialization

- **Rule:** Every response body must be produced by a dedicated output schema's `dump()` (or `.dump(many=True)` for collections), never by hand-building a dict or returning a SQLAlchemy model.
- **Rationale:** Guarantees a single, reviewable definition of what each endpoint exposes, instead of field lists scattered across route handlers.
- **Example:**
  ```python
  card = card_service.get_card(card_id, current_user)
  return success_response(data=card_response_schema.dump(card))
  ```

- **Rule:** Define a separate output schema per resource (e.g. `CardResponseSchema`, `ColumnResponseSchema`, `BoardResponseSchema`) rather than reusing the input schema for serialization.
- **Rationale:** Input and output shapes serve different purposes — input schemas validate what a client may send, output schemas control what the server exposes — and conflating them leaks write-only or internal fields into responses.
- **Example:** `CreateCardSchema` accepts `column_id` and `title` on write; `CardResponseSchema` additionally exposes `id`, `position`, `created_at`, `label_ids`, and `comment_count` on read.

- **Rule:** Define explicit field-level rules for nested or related resources: embed a nested schema, return a reference id, or omit the relationship entirely — and apply the same choice everywhere that resource is serialized.
- **Rationale:** Prevents inconsistent payload shapes (sometimes embedded, sometimes just an id) across endpoints and avoids unbounded or circular nested serialization.
- **Example:** `CardResponseSchema` always returns `column_id` and `label_ids` (not embedded `column`/`label` objects); a dedicated `BoardDetailResponseSchema` is used only for the single-board detail endpoint, where columns are embedded with their cards nested one level deep and no further (cards never embed their own board or column back-reference).

- **Rule:** Serialize `datetime`, `UUID`, `Decimal`, and enum fields with one fixed, documented format across all schemas (ISO 8601 UTC for datetimes, string for UUIDs, string for decimals, the enum's string value).
- **Rationale:** Prevents each schema from picking its own format, which breaks frontend parsing and makes responses inconsistent across the API.
- **Example:** `due_date` on a card and `created_at` on a comment both always serialize as `"2026-11-11T13:00:00Z"`; `BoardMembership.role` always serializes as `"owner"` / `"member"` / `"viewer"`, never as a numeric enum value.

- **Rule:** When a field must be hidden or shown based on who is asking (e.g. a board's full member list vs. a non-member's limited preview), control that in the service layer by choosing which schema or `only`/`exclude` fields to apply — never by filtering fields in the route handler.
- **Rationale:** Keeps field-level authorization alongside the other authorization rules in the service layer, and keeps route handlers within the 5-line logic limit.
- **Example:** `board_service.get_board(board_id, current_user)` returns a dict that the route dumps with either `BoardDetailResponseSchema` (members and all columns/cards) or `BoardPreviewResponseSchema` (name and column count only), chosen by the service based on the current user's `BoardMembership` role.

## 3. Response Envelope

- **Rule:** Every successful API response with a body must use `{ "data": ... }` as its response envelope.
- **Rationale:** Provides a predictable response structure for frontend integration.
- **Example:**
  ```json
  {
    "data": {
      "id": "123",
      "title": "Design review checklist"
    }
  }
  ```

- **Rule:** Every error response must use `{ "error": ... }` as its response envelope, and `error` must always be an object with a fixed shape: `{ "code": "<MACHINE_READABLE_CODE>", "message": "<human-readable summary>", "fields": { ... } }`, where `fields` is present only for validation errors.
- **Rationale:** A single, fixed error shape lets frontend code branch on `error.code` without first checking whether `error` is a string or an object, which the previous mixed examples (`"error": "Card not found"` vs. `"error": { "title": [...] }`) did not guarantee.
- **Example:**
  ```json
  {
    "error": {
      "code": "CARD_NOT_FOUND",
      "message": "Card not found"
    }
  }
  ```

- **Rule:** Do not introduce additional envelope structures such as `success`, `errors`, or inconsistent message fields.
- **Rationale:** Prevents multiple response formats across the API.
- **Example:** Return `{ "error": { "code": "FORBIDDEN", "message": "You are not a member of this board" } }` instead of `{ "success": false, "message": "Forbidden" }`.

- **Rule:** Every application-specific exception must declare a stable, uppercase `code` (e.g. `CARD_NOT_FOUND`) in addition to its HTTP status mapping; the global error handler reads this code into the envelope.
- **Rationale:** HTTP status alone is too coarse for frontend logic (multiple error cases can share a 400 or 404), and matching on the English `message` text is brittle across copy changes or localization.
- **Example:** `CardNotFoundException`, `ColumnNotFoundException`, and `BoardNotFoundException` all map to HTTP 404 but produce distinct `code` values so the frontend can distinguish "this card was deleted" from "this board link is invalid."

- **Rule:** Validation errors must put the field-to-message mapping inside `error.fields`, keyed by field name, with `error.code` set to a single constant (e.g. `VALIDATION_ERROR`).
- **Rationale:** Preserves the standard, fixed error envelope while still providing actionable field-level feedback, and keeps validation errors distinguishable from other error types by `code` alone.
- **Example:**
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "The request could not be validated.",
      "fields": {
        "title": ["Title is required"],
        "column_id": ["Invalid UUID"]
      }
    }
  }
  ```

- **Rule:** Use appropriate HTTP status codes independently of the response envelope.
- **Rationale:** Maintains standard HTTP semantics while keeping response structures consistent.
- **Example:**
  - `200` — Successful request (e.g. fetching a board).
  - `201` — Resource created (e.g. a new card or label).
  - `204` — Successful request with no response body (e.g. deleting a card, removing a member — the body must be empty, never `{ "data": null }` or any other envelope).
  - `400` — Invalid request or validation failure.
  - `401` — Unauthenticated.
  - `403` — Forbidden (e.g. a `viewer` attempting to move a card).
  - `404` — Resource not found.
  - `409` — Resource conflict (e.g. inviting a user who is already a board member).
  - `500` — Internal server error.

- **Rule:** Return explicitly defined response fields instead of exposing SQLAlchemy models directly.
- **Rationale:** Prevents accidental exposure of internal database fields and keeps API contracts stable.
- **Example:** Serialize a board membership response with `user_id`, `role`, and `joined_at`, excluding internal invitation tokens or raw foreign key join artifacts.

- **Rule:** Use consistent pagination metadata inside the `data` object for collection endpoints only — a nested list within a single resource response (e.g. a card's comments or labels embedded in the card detail) is returned as a plain array, without `items`/`pagination` wrapping, unless that nested list is independently paginated.
- **Rationale:** Ensures predictable handling of large datasets without introducing a different response envelope, and keeps the `items`/`pagination` shape reserved for genuine top-level collection endpoints.
- **Example:**
  ```json
  {
    "data": {
      "items": [],
      "pagination": {
        "page": 1,
        "per_page": 20,
        "total": 100,
        "total_pages": 5
      }
    }
  }
  ```
  A board's comment list on `GET /boards/<id>/activity` is paginated this way; the small `label_ids` array embedded in a single card's detail response is not.

- **Rule:** Treat the envelope shape as additive-only: new keys may be added to `data`, `error`, or `pagination` at any time, and clients must not fail on unrecognized fields.
- **Rationale:** Lets the API evolve without a breaking-change process for every new field, as long as existing fields and their types are never removed or repurposed.
- **Example:** Adding `data.position` to a card response when drag-and-drop ships is a non-breaking change; renaming `error.message` to `error.detail` is not.

## 4. Authentication & Authorization

- **Rule:** Authentication tokens must be JSON Web Tokens (JWT, RFC 7519), issued and verified with PyJWT using the HS256 algorithm and the app's `SECRET_KEY` as the signing secret. Each token's payload must carry the registered `sub` claim (the user id) and the registered `iat`/`exp` claims, with `exp` set to the token's validity period from issuance; no other library (e.g. `itsdangerous`) may be used to issue the application's own auth tokens.
- **Rationale:** A standard JWT lets any JWT-aware client (notably the frontend) read a token's own `exp` claim to show session state or pre-empt an obviously-expired request, without a server round trip; using the registered claim names instead of custom fields keeps the token interoperable with standard JWT tooling and libraries on both ends.
- **Example:**
  ```python
  payload = {"sub": str(user.id), "iat": now, "exp": now + timedelta(seconds=TOKEN_MAX_AGE_SECONDS)}
  token = jwt.encode(payload, current_app.config["SECRET_KEY"], algorithm="HS256")
  ```
  `SECRET_KEY` must be at least 32 bytes long outside local development, per PyJWT's own minimum-key-length guidance for HS256 (RFC 7518 Section 3.2) — `.env.example`'s `change-me` placeholder is for local development only.

- **Rule:** Apply `@token_required` to every protected API route.
- **Rationale:** Ensures unauthenticated requests are rejected before protected route logic executes.
- **Example:**
  ```python
  @bp.patch("/cards/<uuid:card_id>/move")
  @token_required
  def move_card(card_id):
      ...
  ```

- **Rule:** Only `POST /api/auth/register` and `POST /api/auth/login` are exempt from `@token_required`, unless an approved specification explicitly defines another public endpoint (e.g. accepting a board invite link).
- **Rationale:** Establishes a secure default where all resources require authentication.
- **Example:** Board, column, card, label, comment, and membership endpoints all require a valid token.

- **Rule:** Return HTTP 401 when authentication is missing, invalid, or expired.
- **Rationale:** Ensures authentication failures are handled consistently before protected operations execute.
- **Example:**
  ```json
  {
    "error": {
      "code": "AUTHENTICATION_REQUIRED",
      "message": "Authentication required"
    }
  }
  ```

- **Rule:** Separate authentication from authorization.
- **Rationale:** Authentication identifies the user, while authorization determines what the user can access or perform.
- **Example:** Verify the user's identity before checking whether their `BoardMembership` role permits moving a card on that board.

- **Rule:** Enforce authorization and board-membership checks on the backend, never relying on frontend restrictions.
- **Rationale:** Frontend controls can be bypassed by direct API requests.
- **Example:** Verify that the current user has a `BoardMembership` row for the board before allowing them to read or modify any of its columns or cards — a valid token alone is not sufficient.

- **Rule:** Perform business-operation permission checks in the service layer, scoped to the membership role hierarchy (`owner` > `member` > `viewer`).
- **Rationale:** Ensures authorization rules remain consistent even when services are called outside HTTP routes, and keeps role semantics in one place.
- **Example:** `card_service.move_card()` verifies the current user is at least a `member` on the card's board; `board_service.delete_board()` and `membership_service.change_role()` verify the current user is the board's `owner`; `viewer` may read but never write.

- **Rule:** Apply the principle of least privilege.
- **Rationale:** Users should only access resources and operations necessary for their responsibilities.
- **Example:** A `viewer` can fetch board/column/card data but cannot create, move, or delete cards, invite members, or change roles.

- **Rule:** Every card, column, label, and comment operation must re-derive its board through the resource hierarchy and check membership on that board — never trust a `board_id` passed directly in the body when it can be derived from the path or an existing row.
- **Rationale:** Prevents a user who is a member of Board A from manipulating resources that actually belong to Board B by supplying a mismatched id.
- **Example:** `comment_service.delete_comment(comment_id, current_user)` loads the comment, follows `comment.card.column.board_id`, and checks membership on that derived board id rather than any board id the client might have sent.

- **Rule:** Never expose passwords, authentication tokens, or sensitive credentials — including board invite tokens — in API responses or logs.
- **Rationale:** Protects user accounts and prevents credential leakage.
- **Example:** Return a board invite's `email`, `role`, and `expires_at`, but never its raw invite token, in any list or detail response; only the single-use "accept invite" flow receives the token, via a dedicated, non-logged parameter.

## 5. Error Handling

- **Rule:** Define application-specific exceptions in `app/exceptions.py`.
- **Rationale:** Establishes a centralized and reusable collection of application error types.
- **Example:**
  ```python
  class CardNotFoundException(Exception):
      pass

  class ColumnNotFoundException(Exception):
      pass

  class BoardNotFoundException(Exception):
      pass

  class NotBoardMemberException(Exception):
      pass

  class InsufficientRoleException(Exception):
      pass

  class StalePositionException(Exception):
      pass
  ```

- **Rule:** Services must raise typed exceptions for expected business failures instead of returning HTTP responses.
- **Rationale:** Keeps business logic independent of HTTP handling and makes services easier to test.
- **Example:**
  ```python
  if not card:
      raise CardNotFoundException("Card not found")
  if membership.role == "viewer":
      raise InsufficientRoleException("Viewers cannot move cards")
  ```

- **Rule:** Use one global error handler to map application exceptions to appropriate HTTP status codes and `{ "error": ... }` responses.
- **Rationale:** Ensures consistent error-to-HTTP mapping across all endpoints.
- **Example:** `CardNotFoundException` returns HTTP 404:
  ```json
  {
    "error": {
      "code": "CARD_NOT_FOUND",
      "message": "Card not found"
    }
  }
  ```

- **Rule:** Handle Marshmallow validation errors and authentication errors through the same centralized response convention.
- **Rationale:** Prevents individual routes from implementing inconsistent error responses.
- **Example:** Validation errors return HTTP 400, while invalid authentication returns HTTP 401, and `NotBoardMemberException` returns HTTP 403 via the same handler.

- **Rule:** Map expected exceptions to explicit HTTP status codes.
- **Rationale:** Ensures predictable API behavior for known application failures.
- **Example:**
  - `ValidationError` → 400, `code: VALIDATION_ERROR`
  - `UnauthorizedException` → 401, `code: AUTHENTICATION_REQUIRED`
  - `NotBoardMemberException` / `InsufficientRoleException` → 403, `code: FORBIDDEN`
  - `CardNotFoundException` / `ColumnNotFoundException` / `BoardNotFoundException` → 404, `code: CARD_NOT_FOUND` / `COLUMN_NOT_FOUND` / `BOARD_NOT_FOUND`
  - `ConflictException` (e.g. duplicate board invite) → 409, `code: CONFLICT`
  - `StalePositionException` (concurrent drag-and-drop reorder conflict) → 409, `code: STALE_POSITION`
  - Unexpected exceptions → 500, `code: INTERNAL_ERROR`

- **Rule:** Never expose Python tracebacks, SQLAlchemy exceptions, database details, or internal implementation information to API consumers.
- **Rationale:** Protects sensitive application information and prevents information leakage.
- **Example:** Unexpected exceptions return HTTP 500 with a generic error message while the full exception is logged internally.

- **Rule:** Log unexpected errors with sufficient context for debugging without logging passwords, tokens, or sensitive personal data.
- **Rationale:** Makes production issues traceable without compromising security.
- **Example:** Log the exception, request identifier, endpoint, operation context, and relevant `board_id`/`card_id` — never the invite token or password.

- **Rule:** Roll back database transactions whenever a database operation fails, especially during multi-row reposition updates.
- **Rationale:** Prevents partial writes and inconsistent database state — critical for drag-and-drop, where a single move can touch the positions of several sibling cards or columns.
- **Example:** If moving a card between columns fails after updating the source column's remaining card positions but before updating the destination column, roll back the entire transaction so the board's ordering never ends up half-shifted.

- **Rule:** Do not silently swallow exceptions.
- **Rationale:** Prevents hidden failures and makes application behavior easier to diagnose.
- **Example:** Log and re-raise unexpected exceptions or allow the global handler to process them.

## 6. Ordering & Real-Time Considerations

- **Rule:** Maintain an explicit `position` field (float or gapped integer) on `Column` (relative to its board) and on `Card` (relative to its column); never derive display order from `created_at` or row id.
- **Rationale:** Drag-and-drop reordering requires inserting an item between two existing items without rewriting every sibling's position on every move.
- **Example:** Moving a card between position `1.0` and `2.0` assigns it `1.5`; a periodic rebalancing job normalizes positions back to integers when gaps get too small.

- **Rule:** Reposition operations (`move_card`, `reorder_columns`) must read and update affected rows inside a single transaction with appropriate row locking, not as separate read-then-write calls from the route layer.
- **Rationale:** Two users dragging cards in the same column at the same time can otherwise produce duplicate or skipped positions.
- **Example:** `card_service.move_card()` locks the source and destination columns' card rows, computes the new position, and commits atomically.

- **Rule:** If the application broadcasts real-time updates (e.g. via WebSocket) when a board changes, the broadcast must be triggered from the service layer after a successful commit, never from the route handler or before the transaction completes.
- **Rationale:** Prevents clients from receiving update events for changes that are later rolled back.
- **Example:** `card_service.move_card()` commits the position change, then calls `realtime_service.broadcast_card_moved(board_id, payload)`.