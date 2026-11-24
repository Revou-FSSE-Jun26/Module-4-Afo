"""Marshmallow schemas for the `boards` blueprint (Board_Service).

See design.md "`boards` blueprint — Board_Service" and requirements.md
Requirement 3 (Board Management).
"""

from marshmallow import Schema, ValidationError, fields, validate


def _not_blank(value: str) -> None:
    """Rejects a string that is empty or contains only whitespace."""
    if not value.strip():
        raise ValidationError("Field may not be empty or whitespace-only.")


# Shared validation for the Board's only writable field, applied identically
# on create and update so both reject a missing, empty, whitespace-only, or
# over-length name the same way (R3.1, R3.5, R3.9).
_name_validators = [validate.Length(min=1, max=100), _not_blank]


class CreateBoardSchema(Schema):
    """Validates a Board creation request body.

    Validates: Requirements 3.1, 3.9
    """

    name = fields.String(required=True, validate=_name_validators)


class UpdateBoardSchema(Schema):
    """Validates a Board rename request body.

    Validates: Requirements 3.5, 3.9
    """

    name = fields.String(required=True, validate=_name_validators)


class BoardResponseSchema(Schema):
    """Serializes a Board's own fields, with no nested Columns/Cards.

    Used for board creation, the board list, and board update responses
    (R3.1, R3.2, R3.5).
    """

    id = fields.String(dump_only=True)
    name = fields.String(dump_only=True)
    created_at = fields.DateTime(dump_only=True)
    updated_at = fields.DateTime(dump_only=True)


class CardSummarySchema(Schema):
    """Serializes a Card nested two levels inside `BoardDetailResponseSchema`.

    Includes `version` (for optimistic-locking move/reorder requests) and
    `is_stale`/`days_in_column`/`label_ids`/`comment_count` (for Staleness
    badges and Label chips), computed by `board_service.get_board` the
    same way `card_service.get_card`/`card_service.compute_staleness`
    compute them for the single-Card detail endpoint — batched across the
    whole Board rather than per Card (`board-detail-nested-fields`
    bugfix). This is still not the full `CardResponseSchema` shape
    (`description`, timestamps, etc. still belong only to the `cards`
    blueprint's own endpoints); `due_date` is included since the board
    view's Cards need it too.
    """

    id = fields.String(dump_only=True)
    title = fields.String(dump_only=True)
    position = fields.Decimal(as_string=True, dump_only=True)
    version = fields.Integer(dump_only=True)
    is_stale = fields.Boolean(dump_only=True)
    days_in_column = fields.Decimal(as_string=True, dump_only=True)
    label_ids = fields.List(fields.UUID(), dump_only=True)
    comment_count = fields.Integer(dump_only=True)
    assignee_id = fields.UUID(dump_only=True, allow_none=True)
    due_date = fields.Date(dump_only=True, allow_none=True)


class ColumnSummarySchema(Schema):
    """Serializes a Column nested inside `BoardDetailResponseSchema`,
    together with its own Cards ordered by position (R3.3).

    Includes `version` (for optimistic-locking reorder requests), read
    directly off the Column model (`board-detail-nested-fields` bugfix);
    other full Column fields still belong to the `columns` blueprint's own
    endpoints (Task 11), not here.
    """

    id = fields.String(dump_only=True)
    name = fields.String(dump_only=True)
    position = fields.Decimal(as_string=True, dump_only=True)
    version = fields.Integer(dump_only=True)
    cards = fields.List(fields.Nested(CardSummarySchema), dump_only=True)


class BoardDetailResponseSchema(Schema):
    """Serializes a single Board together with its Columns ordered by
    position, each with its own Cards ordered by position (R3.3).

    Used only by the single-board detail endpoint (`GET /api/boards/<id>`);
    every other Board-returning endpoint uses `BoardResponseSchema` instead,
    per `backend.md`'s rule that the same resource is embedded the same way
    everywhere it is serialized.
    """

    id = fields.String(dump_only=True)
    name = fields.String(dump_only=True)
    created_at = fields.DateTime(dump_only=True)
    updated_at = fields.DateTime(dump_only=True)
    columns = fields.List(fields.Nested(ColumnSummarySchema), dump_only=True)
