/**
 * Mirrors `LabelResponseSchema` (app/blueprints/labels/schema.py).
 */

export interface Label {
  id: string;
  board_id: string;
  name: string;
  color: string;
  created_at: string;
  updated_at: string;
}
