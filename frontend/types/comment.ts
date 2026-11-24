/**
 * Mirrors `CommentResponseSchema` (app/blueprints/comments/schema.py).
 */

export interface Comment {
  id: string;
  card_id: string;
  author_id: string;
  body: string;
  created_at: string;
}
