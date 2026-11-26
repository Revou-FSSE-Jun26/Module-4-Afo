/**
 * Mirrors `CardResponseSchema` (app/blueprints/cards/schema.py).
 *
 * `label_ids`, `comment_count`, `is_stale`, and `days_in_column` are
 * read-time computed fields the backend populates on every `GET`/mutation
 * response, not columns on the underlying model — see
 * `card_service.compute_staleness` (Requirement 15).
 */

export interface Card {
  id: string;
  column_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  position: string;
  version: number;
  column_entered_at: string;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  label_ids: string[];
  comment_count: number;
  is_stale: boolean;
  days_in_column: string;
  assignee_id: string | null;
}
