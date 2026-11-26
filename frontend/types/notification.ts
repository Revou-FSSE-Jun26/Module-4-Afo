/**
 * Mirrors `NotificationResponseSchema` (app/blueprints/notifications/schema.py).
 *
 * `card_id` is nullable: present for `comment_added`/`card_assigned`/
 * `card_due_soon`/`card_stale`/`card_due_reminder`, `null` for
 * `board_invite`, and also `null` after the Card it referred to is
 * deleted — the Notification's own persisted `message` still renders
 * either way (backend Requirement 17.11).
 */

export type NotificationType =
  | "comment_added"
  | "card_assigned"
  | "board_invite"
  | "card_due_soon"
  | "card_stale"
  | "card_due_reminder";

export interface Notification {
  id: string;
  type: NotificationType;
  message: string;
  board_id: string;
  card_id: string | null;
  is_read: boolean;
  created_at: string;
}
