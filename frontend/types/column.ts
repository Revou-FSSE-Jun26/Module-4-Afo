/**
 * Mirrors `ColumnResponseSchema` (app/blueprints/columns/schema.py).
 *
 * `position` and `version` are serialized as strings/numbers exactly as
 * the backend dumps them: `position` is a SQL `NUMERIC` dumped as a
 * string, `version` is a plain integer.
 */

export interface Column {
  id: string;
  board_id: string;
  name: string;
  position: string;
  version: number;
  created_at: string;
  updated_at: string;
}
