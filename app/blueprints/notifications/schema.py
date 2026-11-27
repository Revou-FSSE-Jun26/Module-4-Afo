"""Marshmallow schemas for the `notifications` blueprint (Notification_Service).

See design.md "Notifications (Requirement 17)" and requirements.md
Requirement 17 (Notifications). No route takes a JSON request body:
`GET /api/notifications` takes its input from query parameters
(`NotificationListQuerySchema`, below); the rest take no body or their
only input from the path (`PATCH .../<notification_id>/read`).
"""

from marshmallow import Schema, fields, validate


class NotificationListQuerySchema(Schema):
    """Validates `GET /api/notifications`'s `page`/`per_page` query
    parameters (R17.12, R17.13).

    Both are optional, defaulting to `page=1`/`per_page=20` when omitted;
    `per_page` is capped at 100. Deliberately not `strict=True` (unlike
    `MoveCardSchema.target_position`): query-string values always arrive
    as plain strings, so a numeric-string `"2"` must still coerce to
    `2` here rather than being rejected as "not an integer".
    """

    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    per_page = fields.Integer(
        load_default=20, validate=validate.Range(min=1, max=100)
    )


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
