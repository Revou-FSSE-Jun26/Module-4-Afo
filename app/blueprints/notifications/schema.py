"""Marshmallow schemas for the `notifications` blueprint (Notification_Service).

See design.md "Notifications (Requirement 17)" and requirements.md
Requirement 17 (Notifications). This blueprint has no request-body input
schema: every route either takes no body (`GET`/`PATCH .../read-all`) or
takes its only input from the path (`PATCH .../<notification_id>/read`).
"""

from marshmallow import Schema, fields


class NotificationResponseSchema(Schema):
    """Serializes a Notification for API responses (R17.7).

    `card_id` is nullable: present for `comment_added`/`card_assigned`/
    `card_due_soon`/`card_stale`, `null` for `board_invite`, and also
    `null` after the Card it referred to is deleted (R17.11) — the
    Notification's own persisted `message` still renders either way.
    """

    id = fields.UUID(dump_only=True)
    type = fields.String(dump_only=True)
    message = fields.String(dump_only=True)
    board_id = fields.UUID(dump_only=True)
    card_id = fields.UUID(dump_only=True, allow_none=True)
    is_read = fields.Boolean(dump_only=True)
    created_at = fields.DateTime(format="iso", dump_only=True)
