/**
 * Mirrors `MyTaskCardSchema` (app/blueprints/cards/schema.py) — the
 * response shape of `GET /api/cards/mine` (`task-management-backend`
 * Requirement 22). Extends the Board-detail `CardSummary` fields with
 * `board_id`/`board_name`, since this list spans every Board the
 * requesting User belongs to rather than nesting under one.
 */

import type { CardSummary } from "./board";

export interface MyTaskCard extends CardSummary {
  board_id: string;
  board_name: string;
}
