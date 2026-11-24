# Board Detail Nested Fields Bugfix Design

## Overview

`GET /api/boards/<board_id>` serializes its Board through
`BoardDetailResponseSchema`, whose nested `ColumnSummarySchema` and
`CardSummarySchema` (`app/blueprints/boards/schema.py`) were deliberately
kept minimal: Columns expose only `id`/`name`/`position`/`cards`, and Cards
expose only `id`/`title`/`position`. This omits each Column's `version`
(needed for optimistic-locking reorder requests) and each Card's
`version`, `is_stale`, `days_in_column`, `label_ids`, and `comment_count`
(needed to render Staleness badges and Label chips), which the
`task-management-frontend` spec needs available immediately after loading
a Board (Requirements 2.1, 2.2 of `bugfix.md`).

The fix adds these fields to the two nested summary schemas and computes
them in `board_service.get_board` the same way `card_service.get_card`/
`card_service.compute_staleness` already compute them for the single-Card
detail endpoint — but batched across every Column/Card on the Board in a
constant number of additional queries, rather than one query per Card, to
avoid an N+1 query pattern on a Board with many Cards. No other
endpoint's response shape changes.

## Glossary

- **Bug_Condition (C)**: Every nested Column/Card summary object produced
  while serializing a `GET /api/boards/<board_id>` response — the defect
  is unconditional for this endpoint's nested objects, not dependent on
  any particular Column/Card's data.
- **Property (P)**: Each nested Column object includes a correct
  `version`; each nested Card object includes correct `version`,
  `is_stale`, `days_in_column`, `label_ids`, and `comment_count` values,
  computed the same way the `columns`/`cards` blueprints' own detail
  endpoints compute them.
- **Preservation**: The Board's own top-level fields, the `columns`/
  `cards` ordering, the previously-existing `id`/`name`/`position`/`title`
  values, every other endpoint's response shape, and empty-list behavior
  for Boards/Columns with no children — all of which must stay exactly as
  they are today.
- **`board_service.get_board`**: The function in
  `app/blueprints/boards/service.py` that loads a Board with its Columns
  (ordered by `position`) and each Column's Cards (ordered by
  `position`), currently attaching only plain `columns`/`cards` list
  attributes.
- **`card_service.compute_staleness`**: The function in
  `app/blueprints/cards/service.py` that derives `(is_stale,
  days_in_column)` from a Card's `column_entered_at` and the current time
  (`STALE_THRESHOLD_HOURS = 120`).
- **`card_service.get_card`**: The function that computes a single Card's
  `label_ids` (from `CardLabel`), `comment_count` (from `Comment`), and
  staleness fields, one Card at a time, for the single-Card detail
  endpoint — the per-Card logic this bugfix reuses, but batched.

## Bug Details

### Bug Condition

The bug manifests for every Column and every Card nested inside a
`GET /api/boards/<board_id>` response: `ColumnSummarySchema` and
`CardSummarySchema` (`app/blueprints/boards/schema.py`) simply do not
declare the missing fields as output fields, so `board_service.get_board`
never computes them and `BoardDetailResponseSchema.dump` never emits them,
regardless of the Column's/Card's own data.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type NestedSummaryRender
         (a Column or Card object being serialized as part of a
          GET /api/boards/<board_id> response)
  OUTPUT: boolean

  RETURN X.endpoint = "GET /api/boards/<board_id>"
         AND X.object_type IN {"ColumnSummary", "CardSummary"}
END FUNCTION
```

### Examples

- `GET /api/boards/<id>` on a Board with one Column at `version = 3`:
  expected `columns[0].version == 3`; actual: no `version` key present.
- The same Board's Column has one Card whose `column_entered_at` is 200
  hours in the past (so `is_stale` should be `true`, `days_in_column`
  should be `"8.33"`), with two Labels assigned and three Comments:
  expected `columns[0].cards[0]` to include `version`, `is_stale: true`,
  `days_in_column: "8.33"`, `label_ids` (a 2-element list), and
  `comment_count: 3`; actual: only `id`, `title`, and `position` are
  present.
- Edge case — a Board with no Columns: expected (and actual, today)
  `columns == []`; a Column with no Cards: expected (and actual, today)
  that Column's `cards == []`. These must continue to work unchanged.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- The Board's own `id`, `name`, `created_at`, and `updated_at` fields
  (R3.1 of `bugfix.md`).
- `columns` ordered by `position`, and each Column's `cards` ordered by
  `position` (R3.2).
- The existing `id`, `name`, `position` (Columns) and `id`, `title`,
  `position` (Cards) values, unaffected by the added fields (R3.3).
- Every `columns`/`cards` blueprint endpoint's own existing full-detail
  response shape (`ColumnResponseSchema`, `CardResponseSchema`) (R3.4).
- `BoardResponseSchema`, used unchanged by `POST /api/boards`,
  `GET /api/boards`, and `PATCH /api/boards/<board_id>`, with no nested
  `columns`/`cards` (R3.5).
- Empty `columns`/`cards` lists for a Board with no Columns or a Column
  with no Cards, rather than an error (R3.6).

**Scope:**
All inputs that do NOT involve serializing a nested Column/Card summary
within a `GET /api/boards/<board_id>` response are completely unaffected
by this fix. This includes:
- Every other `boards` blueprint endpoint (`POST`, `GET` list, `PATCH`,
  `DELETE`).
- Every `columns`/`cards` blueprint endpoint's own request/response
  handling.
- The Board's own top-level fields within the Board-detail response
  itself.

## Hypothesized Root Cause

Based on the bug description and the schemas/service as written, the
cause is fully understood (this is a scoping gap, not an unknown defect):

1. **Schema fields never declared**: `ColumnSummarySchema` and
   `CardSummarySchema` in `app/blueprints/boards/schema.py` simply don't
   declare `version` (Columns) or `version`/`is_stale`/`days_in_column`/
   `label_ids`/`comment_count` (Cards) as output fields, by original
   design (per their own docstrings, which call the omission
   intentional).

2. **Service never computes the values**: `board_service.get_board`
   attaches only plain `columns`/`cards` attributes carrying the ORM
   objects' existing columns; it never calls `compute_staleness` or
   queries `CardLabel`/`Comment`, so even if the schema declared the
   fields, the ORM `Card` objects wouldn't carry `is_stale`,
   `days_in_column`, `label_ids`, or `comment_count` attributes for
   Marshmallow to read.

3. **N+1 risk if computed naively**: Reusing `card_service.get_card`'s
   per-Card query pattern (one `CardLabel` query and one `Comment` count
   query per Card) directly in a loop over every Card on the Board would
   issue `2 * len(cards)` additional queries for one Board-detail request,
   which the fix must avoid per the task's batching requirement.

## Correctness Properties

Property 1: Bug Condition - Nested Column/Card Fields Present and Correct

_For any_ Board (including one with no Columns, or Columns with no
Cards), the fixed `GET /api/boards/<board_id>` response SHALL include a
`version` field on every object in `columns` equal to that Column's own
`version`, and SHALL include `version`, `is_stale`, `days_in_column`,
`label_ids`, and `comment_count` fields on every object in
`columns[].cards`, each equal to the value `card_service.get_card`/
`card_service.compute_staleness` would compute for that same Card.

**Validates: Requirements 2.1, 2.2**

Property 2: Preservation - Unaffected Fields, Ordering, and Other Endpoints

_For any_ request that is NOT a `GET /api/boards/<board_id>` call, or any
part of such a call's response other than the newly-added nested fields,
the fixed code SHALL produce exactly the same result as the original
code: the same Board top-level fields, the same `columns`/`cards`
ordering and existing field values, the same empty-list behavior, and the
same response shape for every other `boards`/`columns`/`cards` endpoint.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**

## Fix Implementation

### Changes Required

**File**: `app/blueprints/boards/schema.py`

**Schemas**: `ColumnSummarySchema`, `CardSummarySchema`

**Specific Changes**:
1. **`ColumnSummarySchema`**: Add `version = fields.Integer(dump_only=True)`,
   matching `ColumnResponseSchema.version`. Rewrite the class docstring to
   drop the "only exposes the fields needed... full Column fields belong
   to the `columns` blueprint" language, since `version` is now included.
2. **`CardSummarySchema`**: Add `version = fields.Integer(dump_only=True)`,
   `is_stale = fields.Boolean(dump_only=True)`,
   `days_in_column = fields.Decimal(as_string=True, dump_only=True)`,
   `label_ids = fields.List(fields.UUID(), dump_only=True)`, and
   `comment_count = fields.Integer(dump_only=True)` — the same field
   declarations as the corresponding fields on `CardResponseSchema`.
   Rewrite the class docstring to drop the "kept minimal... full Card
   detail is only ever returned by the `cards` blueprint's own detail
   endpoint" language.

**File**: `app/blueprints/boards/service.py`

**Function**: `get_board`

**Specific Changes**:
3. **Batch-compute Card label/comment/staleness fields**: After building
   `cards_by_column` (still one `Card` query for the whole Board, as
   today), collect every Card's `id` across all Columns into a single
   `card_ids` list. If `card_ids` is non-empty, issue exactly one
   `CardLabel.query.filter(CardLabel.card_id.in_(card_ids))` query and
   group its rows into a `label_ids_by_card` dict, and exactly one
   `Comment` query grouped/counted by `card_id` (e.g.
   `db.session.query(Comment.card_id, func.count()).filter(Comment.card_id.in_(card_ids)).group_by(Comment.card_id)`)
   into a `comment_count_by_card` dict defaulting to `0`. Compute
   `now = datetime.now(timezone.utc)` once and, for every Card, call
   `card_service.compute_staleness(card.column_entered_at, now)` and
   attach `card.is_stale`, `card.days_in_column`, `card.label_ids`
   (`label_ids_by_card.get(card.id, [])`), and `card.comment_count`
   (`comment_count_by_card.get(card.id, 0)`) — mirroring
   `card_service.get_card`'s per-Card attachment, but computed from
   dicts built in a constant number of queries instead of per Card. This
   keeps the Board/Column/Card queries at the same fixed count regardless
   of how many Columns or Cards the Board has.
4. **No change needed for Column `version`**: `BoardColumn.version` is
   already a real model column read by `columns` (no new computation);
   only the schema change (Change 1) is needed to expose it here.

**File**: `app/blueprints/boards/schema.py` and `.kiro/specs/task-management-backend/design.md`

**Specific Changes**:
5. **Update stale docstrings/references**: Beyond the docstring rewrites
   in Changes 1-2, update the `boards` blueprint row in
   `.kiro/specs/task-management-backend/design.md`'s endpoint table
   (currently "Board detail with Columns/Cards ordered by position
   (R3.3)") to also note that nested Columns/Cards now include their
   `version`/staleness/label/comment fields, so the design doc no longer
   implies the previously-minimal shape.

## Testing Strategy

### Validation Approach

The testing strategy follows a two-phase approach: first, surface
counterexamples that demonstrate the bug on unfixed code, then verify the
fix works correctly and preserves existing behavior.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples that demonstrate the bug BEFORE
implementing the fix, confirming the root cause (the schemas never
declare the fields, and the service never computes them).

**Test Plan**: Call `board_service.get_board` and dump the result through
`BoardDetailResponseSchema` on a Board with a Column (non-zero `version`)
containing a Card with known `column_entered_at` (chosen stale), known
assigned Labels, and known Comments. Run on the UNFIXED code and inspect
the dumped dict's keys.

**Test Cases**:
1. **Column Version Test**: Assert `columns[0]["version"]` is present and
   equals the Column's real `version` (will fail on unfixed code — key
   absent).
2. **Card Fields Test**: Assert `columns[0]["cards"][0]` contains
   `version`, `is_stale`, `days_in_column`, `label_ids`, and
   `comment_count` matching values independently computed the same way
   `card_service.get_card` computes them (will fail on unfixed code — all
   five keys absent).

**Expected Counterexamples**:
- Dumped Column dict has no `"version"` key.
- Dumped Card dict has no `"version"`, `"is_stale"`, `"days_in_column"`,
  `"label_ids"`, or `"comment_count"` keys.
- Confirms root cause: the omission is in the schema declarations and
  the service's lack of computation, not a computation bug.

### Fix Checking

**Goal**: Verify that for every nested Column/Card in a Board-detail
response, the fixed function produces the expected fields with correct
values.

**Pseudocode:**
```
FOR ALL X WHERE isBugCondition(X) DO
  result := BoardDetailResponseSchema().dump(board_service.get_board(board_id, user))
  ASSERT expectedBehavior(result)
END FOR
```

### Preservation Checking

**Goal**: Verify that for every part of the response NOT covered by the
bug condition (other endpoints, the Board's own fields, ordering, and the
previously-existing nested field values), the fixed function produces the
same result as the original function.

**Pseudocode:**
```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT original_response(X) = fixed_response(X)
END FOR
```

**Testing Approach**: Property-based testing is recommended for
preservation checking because it can generate many random combinations of
Column/Card counts, positions, Label assignments, and Comment counts, and
confirm the previously-existing fields/ordering/empty-list behavior stay
identical across all of them — catching an accidental ordering or
attribute-overwrite regression that a handful of manual unit tests might
miss.

**Test Plan**: Observe `board_service.get_board`'s current output for
`id`/`name`/`position`/`title` values and `columns`/`cards` ordering on
the UNFIXED code for various Board shapes (no Columns; Columns with no
Cards; multiple Columns/Cards at different positions), then write
property-based tests asserting those same values/ordering are unchanged
after the fix.

**Test Cases**:
1. **Ordering Preservation**: Columns ordered by `position`, each
   Column's Cards ordered by `position`, unchanged by the fix.
2. **Existing Field Value Preservation**: `id`/`name`/`position`
   (Columns) and `id`/`title`/`position` (Cards) values unchanged by the
   fix.
3. **Empty List Preservation**: A Board with no Columns, or a Column with
   no Cards, still returns `[]` rather than an error.
4. **Other Endpoint Preservation**: `BoardResponseSchema`-based endpoints
   (create/list/update) and every `columns`/`cards` blueprint endpoint's
   response shape unchanged.

### Unit Tests

- Test `board_service.get_board` + `BoardDetailResponseSchema` dump
  includes correct `version` on a Column with a known `version`.
- Test the same dump includes correct `version`, `is_stale`,
  `days_in_column`, `label_ids`, and `comment_count` on a Card with known
  `column_entered_at`, Labels, and Comments.
- Test a Board with no Columns, and a Column with no Cards, still dump
  `columns`/`cards` as `[]`.
- Test the existing `id`/`name`/`position`/`title` values and ordering
  assertions in `test_get_board_returns_columns_and_cards_ordered_by_position`
  still hold.

### Property-Based Tests

- Generate random combinations of Columns (each with a random `version`)
  and Cards (each with a random `column_entered_at`, random assigned
  Labels, random Comment counts) on a Board, and verify every nested
  Column/Card's new fields match independently-computed expected values.
- Generate random Board shapes (varying Column/Card counts and
  positions, including zero of either) and verify `columns`/`cards`
  ordering and the previously-existing field values are preserved
  exactly.

### Integration Tests

- `GET /api/boards/<board_id>` end-to-end: create a Board with Columns
  and Cards (with Labels/Comments attached) through the existing
  `columns`/`cards`/`labels`/`comments` endpoints, then assert the
  Board-detail response's nested objects include the new fields with
  correct values.
- `GET /api/boards/<board_id>` on a freshly created Board (no Columns)
  still returns `columns == []`.
- Confirm `POST /api/boards`, `GET /api/boards`, `PATCH
  /api/boards/<board_id>`, and the `columns`/`cards` blueprint endpoints'
  existing integration tests still pass unchanged.
