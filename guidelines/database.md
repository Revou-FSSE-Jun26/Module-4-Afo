---
inclusion: always
---

# Database Standards — Kanban-Style Task Management App

**Core schema:** `users` ← `board_memberships` → `boards` ← `columns` ← `cards` → `card_labels` → `labels`; `cards` ← `comments`; `cards` ← `attachments`. `boards`, `columns`, and `cards` form the app's central ordered hierarchy, so the rules below call them out specifically wherever the generic rule needs a concrete example.

## 1. Naming Conventions

- **RULE:** Use `snake_case` for table names, column names, indexes, and constraints. Use plural nouns for table names.
  **RATIONALE:** Consistent naming improves readability and prevents naming inconsistencies.
  **EXAMPLE:** `boards`, `columns`, `cards`, `card_labels`, `created_at`, `idx_cards_column_id`.

- **RULE:** Use descriptive names that clearly represent the data they store. Avoid abbreviations unless widely understood.
  **RATIONALE:** Clear names make the database easier to maintain and understand.
  **EXAMPLE:** Use `board_id` instead of `brd_id`; use `column_id` on `cards` rather than a generic `list_id`/`parent_id`, since `column` is this app's own domain term for what other board apps call a generic "list."

- **RULE:** Foreign key columns must use the referenced table's singular entity name followed by `_id`.
  **RATIONALE:** Consistent foreign key naming makes relationships easy to identify.
  **EXAMPLE:** `board_id` on `columns`, `column_id` on `cards`, `card_id` on `comments` and `attachments`.

- **RULE:** Keep every identifier (table, column, index, or constraint name) under the database's identifier length limit, and shorten generated names explicitly when a pattern would exceed it.
  **RATIONALE:** PostgreSQL silently truncates identifiers over 63 bytes, which can make two distinct auto-generated names collide or make an index impossible to identify from its name.
  **EXAMPLE:** `idx_card_labels_card_id_label_id` is safe; avoid letting a longer composite on `board_memberships` truncate silently.

- **RULE:** Name indexes and constraints by a fixed pattern that encodes their kind and the columns involved: `idx_<table>_<column(s)>` for indexes, `fk_<table>_<column>` for foreign keys, `uq_<table>_<column(s)>` for unique constraints, `ck_<table>_<column>` for check constraints.
  **RATIONALE:** A single mechanical pattern lets anyone infer an index or constraint's purpose from its name alone, instead of relying on one-off naming per table.
  **EXAMPLE:** `uq_board_memberships_board_id_user_id`, `ck_cards_position_non_negative`.

- **RULE:** Store enum-like values as lowercase `snake_case` strings, matching the naming style used elsewhere in the schema.
  **RATIONALE:** Keeps stored values consistent with column/table naming and avoids mixed-case string comparisons.
  **EXAMPLE:** `role = 'owner'` / `'member'` / `'viewer'` on `board_memberships`, not `'Owner'` or `'OWNER'`.

## 2. Required Columns

- **RULE:** Every table must have a primary key unless the specification explicitly defines a keyless structure.
  **RATIONALE:** Primary keys uniquely identify records and support reliable relationships.
  **EXAMPLE:** `id UUID PRIMARY KEY` on `boards`, `columns`, `cards`.

- **RULE:** Every table storing application-managed records must include `created_at` and `updated_at` unless explicitly unnecessary.
  **RATIONALE:** Timestamps provide basic record lifecycle tracking.
  **EXAMPLE:** `created_at TIMESTAMPTZ NOT NULL`, `updated_at TIMESTAMPTZ NOT NULL` on every one of `boards`, `columns`, `cards`, `comments`.

- **RULE:** Tables requiring soft deletion must include `deleted_at` as a nullable timestamp. Distinguish soft deletion from **archiving** — a board-app-style "archive this board/card" action is a distinct, user-reversible state and must use its own `archived_at` nullable timestamp, not `deleted_at`.
  **RATIONALE:** Soft deletion preserves historical records without permanently removing data, but conflating it with archiving would make an archived (still fully visible-on-request, restorable-by-the-owner) board behave like a deleted one in every query that filters on `deleted_at IS NULL`.
  **EXAMPLE:** `boards.archived_at TIMESTAMPTZ NULL` (board hidden from the active board list but still fully intact and unarchivable by its owner) is separate from `boards.deleted_at TIMESTAMPTZ NULL` (board slated for permanent removal, e.g. after a retention window).

- **RULE:** Do not add standard columns automatically when they are not relevant to the entity or explicitly required by the specification.
  **RATIONALE:** Prevents unnecessary columns and avoids assumptions about business requirements.
  **EXAMPLE:** Do not add `archived_at` to `comments` or `attachments` unless the spec calls for archiving individual comments — only `boards` and `cards` are archivable entities in this app.

- **RULE:** A table with `deleted_at` that also needs uniqueness on one or more columns must enforce that uniqueness with a partial/conditional unique index scoped to live rows, never a plain unique constraint.
  **RATIONALE:** A plain unique constraint still counts a soft-deleted row's value as taken, so a user who was "deleted" can never re-register with the same email; scoping the index to `deleted_at IS NULL` fixes this without giving up soft deletion.
  **EXAMPLE:** `CREATE UNIQUE INDEX uq_users_email_active ON users (email) WHERE deleted_at IS NULL;`

- **RULE:** Entities whose records are created or modified by a specific actor must include `created_by` and, where updates are tracked, `updated_by` foreign keys to the acting user, in addition to `created_at`/`updated_at`.
  **RATIONALE:** Timestamps alone capture *when* a change happened but not *who* made it, which is often required for audit trails and support investigations.
  **EXAMPLE:** `cards.created_by UUID NOT NULL REFERENCES users(id)` so the activity feed can show who created a card; `cards.updated_by` so it can show who last moved or edited it.

- **RULE:** Tables with rows that can be updated concurrently by multiple requests must include a `version` (or `lock_version`) integer column, incremented on every update, for optimistic locking.
  **RATIONALE:** Without a version check, two concurrent writes can silently overwrite each other (lost update); checking and incrementing `version` on write lets the application detect and reject a stale write instead. This matters specifically for `cards` and `columns`, since two users dragging cards in the same column at the same moment are exactly this scenario.
  **EXAMPLE:** `UPDATE cards SET column_id = :to_column_id, position = :new_position, version = version + 1 WHERE id = :id AND version = :expected_version` — zero rows affected signals a conflicting concurrent drag-and-drop move, and the service layer should re-fetch and retry or surface a conflict rather than silently clobbering the other user's move.

- **RULE:** A card tracking a time-in-column metric (e.g. "how long has this card been in progress") must record the timestamp it entered its current column explicitly, not derive it from `updated_at` — since `updated_at` changes on any edit, not just a column move.
  **RATIONALE:** Reusing `updated_at` to mean "entered this column" breaks the moment anyone edits the card's title or description without moving it, silently resetting the aging clock for an unrelated reason.
  **EXAMPLE:** `cards.column_entered_at TIMESTAMPTZ NOT NULL`, updated only by the move-card operation, separately from the general `updated_at` touch.

## 3. Data Types

- **RULE:** Choose database types based on the actual meaning, range, and precision of the data.
  **RATIONALE:** Appropriate data types prevent invalid values and unnecessary storage.
  **EXAMPLE:** Use `BOOLEAN` for `columns.is_done_column`, `INTEGER` for a board's member count if denormalized, and `TIMESTAMPTZ` for `cards.due_at`.

- **RULE:** Use the same data type for primary keys and their corresponding foreign keys.
  **RATIONALE:** Consistent types ensure reliable relationships and avoid implicit conversions.
  **EXAMPLE:** If `boards.id` is UUID, `columns.board_id` must also be UUID.

- **RULE:** Use fixed-precision decimal types for monetary values. Never use floating-point types for financial calculations.
  **RATIONALE:** Floating-point arithmetic can introduce precision errors.
  **EXAMPLE:** If the app later bills per-board subscriptions, store `DECIMAL(12,2)` for any stored amount — this app has no monetary data in its core schema today, but the rule still governs any billing table added later.

- **RULE:** Define explicit nullability for every column based on business requirements.
  **RATIONALE:** Explicit nullability prevents ambiguous data requirements.
  **EXAMPLE:** `cards.title NOT NULL`, `cards.description NULL` (optional), `cards.due_at NULL` (not every card has a due date), `cards.estimated_hours NULL` (optional estimate, not every card is estimated).

- **RULE:** Use timezone-aware timestamp types for values representing real-world moments when supported by the database.
  **RATIONALE:** Timezone-aware storage avoids ambiguity across different regions, which matters for a board whose members may span time zones.
  **EXAMPLE:** Use `TIMESTAMPTZ` for `cards.due_at`, `cards.column_entered_at`, and every `created_at`/`updated_at`.

- **RULE:** Generate primary key UUIDs at the database level using a time-ordered UUID (e.g. UUID v7) where the database supports it; fall back to random UUID v4 only when time-ordering isn't available.
  **RATIONALE:** Random UUIDs (v4) as primary keys fragment the primary key index's physical locality, degrading insert and range-scan performance at scale; time-ordered UUIDs avoid this while keeping the non-sequential, non-guessable properties UUIDs are chosen for. This matters here because `cards` is expected to be the highest-write-volume table in the app.
  **EXAMPLE:** `id UUID PRIMARY KEY DEFAULT uuidv7()` on `cards`, `columns`, and `boards`.

- **RULE:** Default to unbounded text (`TEXT`) for string columns; use a bounded `VARCHAR(n)` only when the specification defines a genuine maximum length that must be enforced.
  **RATIONALE:** An arbitrary `VARCHAR(255)` on every string column enforces a limit nobody decided on and must be revisited later; `TEXT` with no artificial cap avoids inventing a constraint that isn't a real business rule.
  **EXAMPLE:** `cards.title` capped at 255 characters by the API's Marshmallow schema can still be stored as `TEXT` in the database; `cards.description` has no API-level cap and is `TEXT` for the same reason.

- **RULE:** Represent a fixed, closed set of values with either a native database `ENUM` type or a `VARCHAR` plus `CHECK` constraint — never an unconstrained free-text column — and prefer the `CHECK` constraint approach when the set of values is expected to change over the application's lifetime.
  **RATIONALE:** A native `ENUM` is cheap to store and self-documenting but costly to alter (adding/removing a value typically requires a type migration), while `VARCHAR` + `CHECK` is slightly larger on disk but a simple constraint migration to change.
  **EXAMPLE:** `board_memberships.role` (`owner`, `member`, `viewer`) is a stable, small set and is a reasonable native `ENUM`; `labels.color` is likely to gain new palette options over time and should use `VARCHAR` + `CHECK` against the allowed color set instead.

- **RULE:** Store case-insensitive identifiers such as email addresses either in a case-insensitive type (e.g. PostgreSQL `CITEXT`) or always normalized to lowercase before write, with uniqueness enforced on the normalized form.
  **RATIONALE:** Without normalization, `User@Example.com` and `user@example.com` are treated as distinct values, which both breaks uniqueness guarantees and allows duplicate accounts.
  **EXAMPLE:** `users.email CITEXT UNIQUE NOT NULL`, used for login and for matching a board invite's `email` field to an existing account.

- **RULE:** Use a structured JSON/JSONB column only for genuinely schema-less or sparse data that doesn't warrant its own columns or table; any field queried, filtered, or validated on a regular basis must be a real column.
  **RATIONALE:** JSON columns bypass column-level types, constraints, and indexing, so overusing them trades the database's integrity guarantees for short-term convenience.
  **EXAMPLE:** An `attachments.metadata JSONB` column for arbitrary provider-specific file metadata (e.g. an S3 or Google Drive response payload) is reasonable; storing `cards.title`, `cards.due_at`, or `cards.position` inside a JSON blob instead of as real columns is not, since all three are filtered or sorted on directly.

- **RULE:** Use a fractional numeric type (`NUMERIC`/`DECIMAL`, not `INTEGER`) for any `position` column used to order siblings under drag-and-drop, so a row can be inserted between two existing rows without renumbering every other row.
  **RATIONALE:** Integer positions require shifting every subsequent row's position on an insert-between, which is both a wider write (locks more rows) and a worse fit for a column that two concurrent drags can touch at once; a fractional position lets a new row take the midpoint of its new neighbors with a single-row update.
  **EXAMPLE:** `cards.position NUMERIC NOT NULL` lets a card dropped between position `1` and `2` take `1.5`. A periodic background job renormalizes positions back to clean integers within a column once gaps get too small to bisect further.

## 4. Relationships

- **RULE:** Define relationships explicitly using foreign key constraints.
  **RATIONALE:** Database-level relationships maintain referential integrity.
  **EXAMPLE:** `columns.board_id REFERENCES boards(id)`, `cards.column_id REFERENCES columns(id)`.

- **RULE:** Use one-to-many relationships by placing the foreign key on the child table.
  **RATIONALE:** This represents ownership and dependency without duplicating parent records.
  **EXAMPLE:** Multiple `columns` reference one `board`; multiple `cards` reference one `column`; multiple `comments` reference one `card`.

- **RULE:** Use a junction table for many-to-many relationships.
  **RATIONALE:** Junction tables represent multiple associations without duplicating relationship data.
  **EXAMPLE:** `card_labels` connects `cards` and `labels`; `board_memberships` connects `users` and `boards` (and additionally carries the `role` attribute of that association).

- **RULE:** Define foreign key deletion behavior explicitly. Never rely on implicit database defaults.
  **RATIONALE:** Explicit deletion behavior prevents accidental data loss and orphaned records.
  **EXAMPLE:** `columns.board_id` → `ON DELETE CASCADE` (deleting a board deletes its columns and, transitively, their cards — this is the intended "delete board" behavior); `cards.created_by` → `ON DELETE RESTRICT` or `SET NULL` depending on whether a card must always show an author (don't let deleting a user's account silently cascade into deleting every card they ever created).

- **RULE:** Add unique constraints when a relationship or business requirement requires uniqueness.
  **RATIONALE:** Prevents duplicate associations and invalid data.
  **EXAMPLE:** `board_memberships` uses `UNIQUE(board_id, user_id)` so a user can't hold two memberships (and two conflicting roles) on the same board; `card_labels` uses `UNIQUE(card_id, label_id)` so a label can't be attached to the same card twice.

- **RULE:** Every foreign key column must have a supporting index, created explicitly alongside the constraint.
  **RATIONALE:** PostgreSQL automatically indexes the referenced (parent) side of a foreign key but never the referencing (child) column itself, so joins, filters, and cascading deletes on that column force a sequential scan unless an index is added by hand.
  **EXAMPLE:** `CREATE INDEX idx_cards_column_id ON cards (column_id);` alongside `cards.column_id REFERENCES columns(id)` — this is also the index that makes "list all cards in this column, in order" fast once combined with `position` (see Indexing below).

- **RULE:** For a self-referencing relationship (a table with a foreign key to its own primary key), choose the deletion behavior deliberately per use case rather than defaulting to `CASCADE`, since cascading can delete an entire subtree in one statement.
  **RATIONALE:** `ON DELETE CASCADE` on a self-reference will silently remove every descendant when an ancestor is deleted, which is rarely the intended behavior for hierarchical data.
  **EXAMPLE:** This app has no self-referencing tables in its core schema (no sub-cards or nested boards), so this rule is a placeholder — apply it deliberately if a future feature like "checklist items as sub-cards" introduces one.

- **RULE:** Avoid polymorphic associations (a single column pair like `commentable_type` + `commentable_id` referencing rows in different tables) in favor of either a separate join table per relationship or a supertype/subtype table structure.
  **RATIONALE:** A polymorphic `..._type`/`..._id` pair cannot be enforced with a real foreign key constraint, so referential integrity across the "relationship" is left entirely to application code.
  **EXAMPLE:** This app's `comments` and `attachments` both belong only to `cards` — keep their foreign key as a plain `card_id REFERENCES cards(id)`. If comments are later extended to also attach to a board or column, add a dedicated `board_comments` table rather than turning `comments` polymorphic with a `commentable_type` column.

- **RULE:** Define composite foreign keys explicitly when a child table's relationship to its parent depends on more than one column, rather than relying on a single-column reference plus an application-level check.
  **RATIONALE:** A composite foreign key constraint lets the database enforce the full relationship, instead of trusting application code to keep a secondary column in sync.
  **EXAMPLE:** Not currently needed in this schema — `cards.column_id` alone is sufficient since a card's board is always derivable by following `column_id → board_id`. Introduce a composite key only if a future table needs to validate a card against both its column and board directly.

## 5. Indexing

- **RULE:** Add an index for any column, or leading column of a composite index, that is regularly used in a `WHERE`, `JOIN`, or `ORDER BY` clause — beyond the automatic primary-key and foreign-key indexes.
  **RATIONALE:** Unindexed filter and sort columns force sequential scans that degrade linearly as tables grow, and this is rarely caught until production data volume exposes it.
  **EXAMPLE:** `CREATE INDEX idx_board_memberships_user_id ON board_memberships (user_id);` for "list all boards this user belongs to."

- **RULE:** For composite indexes, order columns from most-selective/most-frequently-filtered-alone to least, and verify that common query patterns use a leading subset of the index's columns.
  **RATIONALE:** A composite index only serves queries that filter on a leading prefix of its columns, so the wrong column order silently makes the index useless for the intended queries.
  **EXAMPLE:** `CREATE INDEX idx_cards_column_id_position ON cards (column_id, position);` serves the board's main query — "all cards in this column, ordered by position" (`WHERE column_id = ? ORDER BY position`) — but not an isolated `WHERE position > ?` query across all columns. The equivalent `idx_columns_board_id_position ON columns (board_id, position)` serves "all columns on this board, in order."

- **RULE:** Use a partial index when a query pattern only ever targets a subset of rows (e.g. active, non-deleted, or pending records).
  **RATIONALE:** A partial index is smaller and faster to maintain than a full-table index when most queries only ever touch a fraction of the rows.
  **EXAMPLE:** `CREATE INDEX idx_boards_owner_active ON boards (created_by) WHERE archived_at IS NULL;` for the main "my active boards" list, since archived boards are excluded from that view by default.

- **RULE:** Review and remove indexes that no query pattern uses.
  **RATIONALE:** Every index adds write overhead and storage cost; an index kept only "in case it helps" imposes an ongoing cost without a corresponding benefit.
  **EXAMPLE:** Drop an index added for a card-aging report that was later removed from the product.

## 6. Check Constraints

- **RULE:** Enforce domain invariants that must always hold with database-level `CHECK` constraints, in addition to application-level validation.
  **RATIONALE:** Application validation (e.g. Marshmallow schemas) can be bypassed by a direct database write, a migration script, or a bug elsewhere in the codebase; a `CHECK` constraint is the last line of defense that holds regardless of how the row was written.
  **EXAMPLE:** `CHECK (position >= 0)` on `cards` and `columns`, `CHECK (estimated_hours IS NULL OR estimated_hours > 0)` on `cards`.

- **RULE:** Use a `CHECK` constraint instead of application logic for invariants that only involve columns within the same row.
  **RATIONALE:** Keeps the constraint co-located with the table definition, where it's visible to anyone inspecting the schema, rather than buried in service code.
  **EXAMPLE:** `CHECK (archived_at IS NULL OR archived_at >= created_at)` on `boards`, rather than validating that ordering only in the service layer.

## 7. Migrations

- **RULE:** Every schema change must be expressed as a versioned, forward-only migration file checked into source control; never modify the database schema by hand.
  **RATIONALE:** Versioned migrations give every environment a single, reproducible, auditable path to the current schema.
  **EXAMPLE:** `migrations/0007_add_cards_column_entered_at.py`.

- **RULE:** Write migrations to be backward-compatible with the currently deployed application code for at least one deploy cycle when the application and database are deployed separately.
  **RATIONALE:** A migration that drops a column or adds a `NOT NULL` constraint the running application doesn't yet expect will break production between the migration running and the new code deploying.
  **EXAMPLE:** Adding `cards.estimated_hours NOT NULL` in one step would break every existing card row; add it nullable first, backfill (or leave `NULL` for "not estimated"), and only add a `NOT NULL` constraint later if the business rule changes to require it.

- **RULE:** Every migration that changes schema must have a corresponding, tested rollback (`down`) migration, unless the change is explicitly irreversible and documented as such.
  **RATIONALE:** A migration without a rollback path turns a bad deploy into a manual recovery operation instead of a simple revert.
  **EXAMPLE:** A migration adding `cards.column_entered_at` pairs with a rollback that drops the column; a migration that backfills and then drops the old `cards.list_id` column in favor of `cards.column_id` states the data loss explicitly if the rollback can't restore the original column's exact prior state.