# Implementation Plan

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Nested Column/Card Fields Present and Correct
  - **CRITICAL**: This test MUST FAIL on unfixed code — failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior from design.md's Property 1 — it will validate the fix when it passes after implementation
  - **GOAL**: Surface counterexamples that demonstrate the bug exists
  - **Scoped PBT Approach**: Scope the property to a concrete Board shape with one Column (known non-default `version`) containing one Card with a known stale `column_entered_at`, known assigned Labels, and known Comments — covering every new field in one deterministic case
  - In `tests/blueprints/boards/test_service.py`, call `board_service.get_board` then dump the result through `BoardDetailResponseSchema().dump(...)` (`app/blueprints/boards/schema.py`); assert `columns[0]["version"]` equals the Column's real `version`, and `columns[0]["cards"][0]` contains `version`, `is_stale`, `days_in_column`, `label_ids`, and `comment_count` equal to values independently computed the same way `card_service.get_card`/`card_service.compute_staleness` compute them (design.md "Bug Condition" formal spec and "Examples")
  - Run test on UNFIXED code
  - **EXPECTED OUTCOME**: Test FAILS (this is correct — it proves the bug exists: the asserted keys are absent from the dumped dict)
  - Document the counterexample found (e.g. "dumped Column dict has no `version` key; dumped Card dict has no `version`/`is_stale`/`days_in_column`/`label_ids`/`comment_count` keys")
  - Mark task complete when test is written, run, and failure is documented
  - _Requirements: 1.1, 1.2, 2.1, 2.2_
  - Resolved 2026-11-14: `tests/blueprints/boards/test_service.py::test_get_board_detail_includes_version_staleness_label_and_comment_fields` already existed in the codebase (not yet reflected in this checklist). Ran it against unfixed code: fails with `KeyError: 'version'` on `dumped["columns"][0]`, matching design.md's predicted counterexample exactly.

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Unaffected Fields, Ordering, and Other Endpoints
  - **IMPORTANT**: Follow observation-first methodology
  - Observe on UNFIXED code: `board_service.get_board` returns `columns` ordered by `position` and each Column's `cards` ordered by `position`; existing `id`/`name`/`position` (Columns) and `id`/`title`/`position` (Cards) values are as created; a Board with no Columns (or a Column with no Cards) dumps `[]`
  - Write property-based tests (random Column/Card counts, positions, including zero of either) asserting those observed ordering/value/empty-list behaviors hold, per design.md's "Preservation Checking" and Preservation Requirements
  - Also add/observe a baseline assertion that `POST /api/boards`, `GET /api/boards`, `PATCH /api/boards/<board_id>` (`BoardResponseSchema`, no nested columns/cards) and the `columns`/`cards` blueprint endpoints' existing response shapes are unaffected
  - Run tests on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms baseline behavior to preserve)
  - Mark task complete when tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_
  - Resolved 2026-11-14: added `test_get_board_preserves_ordering_and_existing_field_values` (Hypothesis property test, 100 examples, `tests/blueprints/boards/test_service.py`) — randomizes Column count (0-6), each Column's Card count (0-4), and both Columns' and Cards' DB insertion order independently of their logical `position`, then asserts `get_board` returns them ordered by `position` with unchanged `id`/`name`/`title`/`position` values. Ran on unfixed code: PASSES, establishing the baseline. The existing `test_create_board_returns_201_with_owner_membership`/`test_list_boards_returns_created_board`/`test_update_board_renames_it` (`test_routes.py`) already serve as the "other endpoint unaffected" baseline, since this fix touches neither `BoardResponseSchema` nor those routes.

- [x] 3. Fix: add version/staleness/label/comment-count fields to the Board-detail response

  - [x] 3.1 Add the new fields to `ColumnSummarySchema` and `CardSummarySchema`
    - In `app/blueprints/boards/schema.py`, add `version = fields.Integer(dump_only=True)` to `ColumnSummarySchema`
    - Add `version = fields.Integer(dump_only=True)`, `is_stale = fields.Boolean(dump_only=True)`, `days_in_column = fields.Decimal(as_string=True, dump_only=True)`, `label_ids = fields.List(fields.UUID(), dump_only=True)`, and `comment_count = fields.Integer(dump_only=True)` to `CardSummarySchema`
    - Rewrite both schemas' docstrings to remove the "kept minimal"/"only exposes the fields needed... full detail belongs to the `columns`/`cards` blueprint's own endpoints" language, per design.md "Fix Implementation" Changes 1-2
    - _Bug_Condition: isBugCondition(X) from design.md — every nested Column/Card summary rendered by GET /api/boards/<board_id>_
    - _Requirements: 2.1, 2.2_

  - [x] 3.2 Batch-compute the new Card fields in `board_service.get_board`
    - In `app/blueprints/boards/service.py`, after building `cards_by_column`, collect every Card's `id` across all Columns into one `card_ids` list
    - If `card_ids` is non-empty, issue one `CardLabel` query filtered by `card_id.in_(card_ids)` grouped into a `label_ids_by_card` dict, and one grouped/counted `Comment` query filtered by `card_id.in_(card_ids)` into a `comment_count_by_card` dict (default `0`) — per design.md "Fix Implementation" Change 3, to keep the query count constant regardless of Column/Card count
    - Compute `now = datetime.now(timezone.utc)` once; for every Card, call `card_service.compute_staleness(card.column_entered_at, now)` and attach `card.is_stale`, `card.days_in_column`, `card.label_ids` (from `label_ids_by_card`), and `card.comment_count` (from `comment_count_by_card`)
    - No change needed for Column `version` — it is already a real model attribute, exposed purely by the schema change in 3.1
    - _Bug_Condition: isBugCondition(X) from design.md_
    - _Expected_Behavior: expectedBehavior(result) — Property 1 in design.md's Correctness Properties_
    - _Preservation: Preservation Requirements from design.md — query count, ordering, and existing attributes must stay unaffected_
    - _Requirements: 2.1, 2.2_

  - [x] 3.3 Update the stale design-doc reference
    - In `.kiro/specs/task-management-backend/design.md`, update the `boards` blueprint endpoint table's `GET /api/boards/<board_id>` row to note that nested Columns/Cards now include their `version`/staleness/label/comment fields, per design.md "Fix Implementation" Change 5
    - _Requirements: 2.1, 2.2_

  - [x] 3.4 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Nested Column/Card Fields Present and Correct
    - **IMPORTANT**: Re-run the SAME test from task 1 — do NOT write a new test
    - The test from task 1 encodes the expected behavior from design.md's Property 1
    - Run the bug condition exploration test from step 1
    - **EXPECTED OUTCOME**: Test PASSES (confirms the bug is fixed)
    - _Requirements: 2.1, 2.2_

  - [x] 3.5 Verify preservation tests still pass
    - **Property 2: Preservation** - Unaffected Fields, Ordering, and Other Endpoints
    - **IMPORTANT**: Re-run the SAME tests from task 2 — do NOT write new tests
    - Run the preservation property tests from step 2
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Confirm all tests still pass after the fix (no regressions)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 4. Update existing tests that assert/rely on the old minimal shape
  - Update `tests/blueprints/boards/test_service.py`'s
    `test_get_board_returns_columns_and_cards_ordered_by_position` (and/or
    add a new assertion alongside it) to also assert the new
    `version`/`is_stale`/`days_in_column`/`label_ids`/`comment_count`
    fields are present with correct values on the dumped result, so the
    existing ordering test also documents the enriched shape
  - Review `tests/blueprints/boards/test_routes.py`'s
    `test_get_board_returns_detail_with_empty_columns` and confirm it
    still passes unchanged (it only asserts `columns == []`, which is
    preserved) — add a second routes test that creates a Column/Card
    (with a Label and a Comment) and asserts the new fields appear
    correctly in the HTTP response body
  - Run the full `tests/blueprints/boards/` and `tests/blueprints/cards/`
    suites and confirm nothing else assumed the old minimal shape
  - _Requirements: 2.1, 2.2, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 5. Checkpoint - Ensure all tests pass
  - Run the full backend test suite and ensure all tests pass; ask the user if questions arise
  - Resolved 2026-11-14: `python -m pytest tests/` — 74 passed, 0 failed (no `tests/blueprints/cards/` directory exists in this codebase, so there was nothing there to run; not introduced or affected by this bugfix). `python -c "import app"` confirms no circular-import issue from the new `board_service` → `card_service.compute_staleness` import.
