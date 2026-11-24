# Bugfix Requirements Document

## Introduction

`GET /api/boards/<board_id>` (`BoardDetailResponseSchema` in
`app/blueprints/boards/schema.py`) returns each Column nested under
`columns` via `ColumnSummarySchema`, and each Card nested under
`columns[].cards` via `CardSummarySchema`. Both nested schemas were
deliberately kept minimal: `ColumnSummarySchema` exposes only `id`,
`name`, `position`, and `cards`; `CardSummarySchema` exposes only `id`,
`title`, and `position`.

The `task-management-frontend` spec's design (`BoardContext`/`useBoard`,
the upcoming `useBoardDnd` mutation hook, and the Staleness/Label-chip
rendering described under Requirements 12.3 and 15.1) needs every Column's
and Card's `version` (for optimistic-locking reorder/move requests), and
every Card's `is_stale`, `days_in_column`, `label_ids`, and
`comment_count` (to render Staleness badges and Label chips) immediately
after loading a Board. Because the Board-detail response omits these
fields today, a frontend client cannot populate them from the initial
load and would need a separate request per Column/Card, which the
frontend design does not otherwise require.

This bugfix adds the missing fields to the Board-detail response's nested
Column/Card summaries, computed the same way the `columns`/`cards`
blueprints' own endpoints already compute them, without changing any
other endpoint's response shape.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN a client calls `GET /api/boards/<board_id>` THEN the system returns each object in `columns` without a `version` field.
1.2 WHEN a client calls `GET /api/boards/<board_id>` THEN the system returns each object in `columns[].cards` without `version`, `is_stale`, `days_in_column`, `label_ids`, or `comment_count` fields.

### Expected Behavior (Correct)

2.1 WHEN a client calls `GET /api/boards/<board_id>` THEN the system SHALL include a `version` field (integer, the Column's real optimistic-locking value) on every object in `columns`.
2.2 WHEN a client calls `GET /api/boards/<board_id>` THEN the system SHALL include `version` (integer, the Card's real optimistic-locking value), `is_stale` (boolean), `days_in_column` (decimal-as-string), `label_ids` (list of the Card's assigned Label UUIDs), and `comment_count` (integer) on every object in `columns[].cards`, each computed the same way `card_service.get_card`/`card_service.compute_staleness` already compute them for the single-Card detail endpoint.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a client calls `GET /api/boards/<board_id>` THEN the system SHALL CONTINUE TO return the Board's own `id`, `name`, `created_at`, and `updated_at` fields unchanged.
3.2 WHEN a client calls `GET /api/boards/<board_id>` THEN the system SHALL CONTINUE TO return `columns` ordered by `position` and each Column's `cards` ordered by `position`.
3.3 WHEN a client calls `GET /api/boards/<board_id>` THEN the system SHALL CONTINUE TO return the same `id`, `name`, `position`, and `title` values on nested Columns/Cards as before, unaffected by the added fields.
3.4 WHEN a client calls `GET /api/boards/<board_id>/columns/<column_id>/cards/<card_id>` or any other `columns`/`cards` blueprint endpoint THEN the system SHALL CONTINUE TO return its existing full-detail response shape unchanged.
3.5 WHEN a client calls `POST /api/boards`, `GET /api/boards`, or `PATCH /api/boards/<board_id>` THEN the system SHALL CONTINUE TO use `BoardResponseSchema` unchanged, with no nested `columns` or `cards`.
3.6 WHEN a client calls `GET /api/boards/<board_id>` for a Board with no Columns or a Column with no Cards THEN the system SHALL CONTINUE TO return an empty `columns`/`cards` list rather than an error.
