/**
 * Mirrors `BoardResponseSchema` and `BoardDetailResponseSchema`
 * (app/blueprints/boards/schema.py).
 *
 * `BoardResponseSchema` is used for board creation, the board list, and
 * board update responses — no nested Columns/Cards. `BoardDetailResponseSchema`
 * additionally embeds each Column (via `ColumnSummarySchema`) ordered by
 * position, each with its own Cards (via `CardSummarySchema`) ordered by
 * position; it is only returned by `GET /api/boards/<id>`.
 *
 * `CardSummary`/`ColumnSummary` are still NOT the same shape as the full
 * `Card`/`Column` types in `types/card.ts`/`types/column.ts` (no
 * `description`/timestamps/etc. — those come only from the
 * `cards`/`columns` blueprints' own endpoints), but since the
 * `board-detail-nested-fields` backend bugfix landed, they do carry
 * `version` (Columns) and `version`/`is_stale`/`days_in_column`/
 * `label_ids`/`comment_count` (Cards) — the same values
 * `card_service.get_card`/`compute_staleness` compute for the single-Card
 * detail endpoint, batched across the whole Board.
 */

export interface Board {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface CardSummary {
  id: string;
  title: string;
  position: string;
  version: number;
  is_stale: boolean;
  days_in_column: string;
  label_ids: string[];
  comment_count: number;
  due_date: string | null;
  assignee_id: string | null;
}

export interface ColumnSummary {
  id: string;
  name: string;
  position: string;
  version: number;
  cards: CardSummary[];
}

export interface BoardDetail extends Board {
  columns: ColumnSummary[];
}
