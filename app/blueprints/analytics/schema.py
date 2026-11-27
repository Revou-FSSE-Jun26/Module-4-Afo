"""Marshmallow schemas for the `analytics` blueprint (Analytics_Service).

See design.md "`analytics` blueprint — Analytics_Service (Requirement 20)"
and requirements.md Requirement 20 (Board Analytics).
"""

from marshmallow import Schema, fields


class SetDoneColumnSchema(Schema):
    """Validates the body of `PATCH /api/boards/<board_id>/done-column`:
    the Column to designate as the Board's Done_Column (R20.8)."""

    column_id = fields.UUID(required=True)


class ColumnCardCountSchema(Schema):
    """A single Column's total Card count (R20.1)."""

    column_id = fields.UUID(dump_only=True)
    name = fields.String(dump_only=True)
    card_count = fields.Integer(dump_only=True)


class MemberActivitySchema(Schema):
    """A single Board member's This_Week activity (R20.4, R20.5)."""

    user_id = fields.UUID(dump_only=True)
    name = fields.String(dump_only=True)
    cards_created = fields.Integer(dump_only=True)
    cards_updated = fields.Integer(dump_only=True)
    comments_authored = fields.Integer(dump_only=True)


class BoardAnalyticsResponseSchema(Schema):
    """The full `GET /api/boards/<board_id>/analytics` response.

    Validates: Requirements 20.1-20.5
    """

    columns = fields.List(fields.Nested(ColumnCardCountSchema), dump_only=True)
    completed_this_week = fields.Integer(dump_only=True)
    member_activity = fields.List(fields.Nested(MemberActivitySchema), dump_only=True)
