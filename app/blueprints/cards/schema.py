"""Marshmallow schemas for the `cards` blueprint (Card_Service).

See design.md "`cards` blueprint — Card_Service", "My Tasks Listing
(Requirement 22)", and "Card staleness computation", and requirements.md
Requirement 7 (Card Management), Requirement 8 (Card Move and Reorder),
Requirement 13 (Card Staleness Indicator), and Requirement 22 (My Tasks
Listing).

`CreateCardSchema`/`UpdateCardSchema` validate only the request shape (R7.2:
`title` present when required, 1-255 chars; `description` at most 10,000
chars; `due_date` an ISO 8601 date). Neither schema declares
`column_entered_at`, `is_stale`, or `days_in_column` as a field, so a
request body that includes any of those keys never reaches `card_service`
with them (R13.7); `card_service` (Task 13.2) derives all three solely from
the Card's own `column_entered_at` column. `card_service` is responsible for
the business rules that depend on existing data, such as where a new Card's
`position` lands or whether a Column belongs to the path's Board.

`MoveCardSchema` validates that `target_column_id` is a present UUID and
`target_position` is a present, non-negative integer, and that `version` is
present (R8.1, R8.5). It intentionally does NOT check `target_position`
against the target Column's current Card count, or `target_column_id`
against the Card's Board: those checks are data-dependent and are enforced
by `card_service.move_card` (Task 13.3), which also uses `version` for
optimistic-locking conflict detection (R8.6).
"""

from marshmallow import Schema, fields, validate

from app.blueprints.boards.schema import CardSummarySchema

#: Shared validator for `title`, applied identically on create and update so
#: both reject a missing, empty, or over-length title the same way (R7.1,
#: R7.2). Unlike `columns`' `name`, R7.2 does not call out a
#: whitespace-only title as a distinct rejection case, so no extra
#: whitespace check is added here.
_title_validator = validate.Length(min=1, max=255)

#: Shared validator for `description`, applied identically on create and
#: update (R7.2).
_description_validator = validate.Length(max=10000)


class CreateCardSchema(Schema):
    """Request body for
    `POST /api/boards/<board_id>/columns/<column_id>/cards` (R7.1, R7.2).
    """

    title = fields.String(required=True, validate=_title_validator)
    description = fields.String(
        required=False, allow_none=True, validate=_description_validator
    )
    due_date = fields.Date(required=False, allow_none=True)


class UpdateCardSchema(Schema):
    """Request body for
    `PATCH /api/boards/<board_id>/columns/<column_id>/cards/<card_id>`
    (R7.2, R7.3, R16.1, R16.2).

    Every field is a partial update: a field omitted from the request body
    is left unchanged by `card_service.update_card`, while `description`/
    `due_date`/`assignee_id` may be explicitly set to `null` to clear them.
    When present, each field is validated the same way as on create.
    `assignee_id`'s shape check here is only "a UUID or null" — whether it
    actually names a User with a BoardMembership on this Card's Board is a
    data-dependent check `card_service.update_card` performs via
    `require_board_membership` (R16.4).
    """

    title = fields.String(required=False, validate=_title_validator)
    description = fields.String(
        required=False, allow_none=True, validate=_description_validator
    )
    due_date = fields.Date(required=False, allow_none=True)
    assignee_id = fields.UUID(required=False, allow_none=True)


class MoveCardSchema(Schema):
    """Request body for `PATCH /api/boards/<board_id>/cards/<card_id>/move`
    (R8.1, R8.5, R8.6).
    """

    target_column_id = fields.UUID(required=True)
    # `strict=True` rejects a float/numeric-string `target_position` (e.g.
    # `1.5`) instead of silently truncating it, per R8.5's "is not an
    # integer" rejection case.
    target_position = fields.Integer(
        required=True, strict=True, validate=validate.Range(min=0)
    )
    version = fields.Integer(required=True, strict=True, validate=validate.Range(min=0))


class CardResponseSchema(Schema):
    """Serializes a `Card` for API responses.

    `id`/`column_id`/`created_by`/`updated_by` as UUIDs, `position` and
    `days_in_column` as strings (both are `Decimal`-backed — `position` is a
    SQL `NUMERIC`, `days_in_column` is a `Decimal` per
    `card_service.compute_staleness` — serialized the same way as
    `ColumnResponseSchema.position`), `column_entered_at`/`created_at`/
    `updated_at` as ISO 8601 UTC, per `backend.md` Section 2a's fixed
    serialization formats.

    `label_ids`, `comment_count`, `is_stale`, and `days_in_column` are
    read-time computed fields populated by `card_service.get_card` (Task
    13.2) rather than columns on the `Card` model (R7.4, R13.4-R13.6); they
    are declared here so routes (Task 13.4) can dump a `card_service`
    result dict directly through this one schema.
    """

    id = fields.UUID(dump_only=True)
    column_id = fields.UUID(dump_only=True)
    title = fields.String(dump_only=True)
    description = fields.String(dump_only=True, allow_none=True)
    due_date = fields.Date(dump_only=True, allow_none=True)
    position = fields.Decimal(as_string=True, dump_only=True)
    version = fields.Integer(dump_only=True)
    column_entered_at = fields.DateTime(format="iso", dump_only=True)
    created_by = fields.UUID(dump_only=True)
    updated_by = fields.UUID(dump_only=True, allow_none=True)
    created_at = fields.DateTime(format="iso", dump_only=True)
    updated_at = fields.DateTime(format="iso", dump_only=True)
    label_ids = fields.List(fields.UUID(), dump_only=True)
    comment_count = fields.Integer(dump_only=True)
    is_stale = fields.Boolean(dump_only=True)
    days_in_column = fields.Decimal(as_string=True, dump_only=True)
    assignee_id = fields.UUID(dump_only=True, allow_none=True)


class MyTaskCardSchema(CardSummarySchema):
    """Serializes a Card returned by `GET /api/cards/mine` (R22).

    Extends the Board-detail `CardSummarySchema` (`boards/schema.py`,
    R3.10) — the same per-Card fields (title, due_date, is_stale,
    days_in_column, label_ids, comment_count, assignee_id, version,
    R22.2) — with `board_id`/`board_name`, since this list spans every
    Board the requesting User belongs to rather than nesting under one.
    """

    board_id = fields.UUID(dump_only=True)
    board_name = fields.String(dump_only=True)
