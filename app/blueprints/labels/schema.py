"""Marshmallow schemas for the `labels` blueprint (Label_Service).

See design.md "`labels` blueprint — Label_Service" and requirements.md
Requirement 9 (Label Management and Assignment).

`CreateLabelSchema` validates only the request shape (R9.2: `name` present,
1-50 chars, not whitespace-only; `color` one of the Board's predefined
allowed color values). `label_service` (Task 15.2) is responsible for the
business rules that depend on existing data, such as cross-Board validation
when assigning a Label to a Card.

`AssignLabelSchema` validates that `label_id` is a present UUID (R9.4). It
intentionally does NOT check that the Label belongs to the same Board as the
Card: that check is data-dependent and enforced by
`label_service.assign_label` (Task 15.2), which raises
`CrossBoardReferenceException` otherwise (R9.5).
"""

from marshmallow import Schema, ValidationError, fields, validate

from app.models.label import ALLOWED_LABEL_COLORS


def _not_whitespace_only(value):
    """Rejects a name that consists only of whitespace (R9.2).

    `validate.Length` already rejects an empty string; this catches the
    remaining case (e.g. `"   "`) that `Length` alone would accept.
    """
    if not value.strip():
        raise ValidationError("Name must not consist only of whitespace.")


class CreateLabelSchema(Schema):
    """Request body for `POST /api/boards/<board_id>/labels` (R9.1, R9.2)."""

    name = fields.String(
        required=True,
        validate=[validate.Length(min=1, max=50), _not_whitespace_only],
    )
    color = fields.String(
        required=True, validate=validate.OneOf(ALLOWED_LABEL_COLORS)
    )


class UpdateLabelSchema(CreateLabelSchema):
    """Request body for `PATCH /api/boards/<board_id>/labels/<label_id>`
    (R9.11, R9.12).

    Same validation as `CreateLabelSchema`: the edit form always submits
    `name` and `color` together as a full replace, so there is no
    partial-update case to support.
    """


class AssignLabelSchema(Schema):
    """Request body for
    `POST /api/boards/<board_id>/cards/<card_id>/labels` (R9.4).
    """

    label_id = fields.UUID(required=True)


class LabelResponseSchema(Schema):
    """Serializes a `Label` for API responses.

    `id`/`board_id` as strings, `name`/`color` as strings,
    `created_at`/`updated_at` as ISO 8601 UTC, per `backend.md` Section 2a's
    fixed serialization formats.
    """

    id = fields.UUID(dump_only=True)
    board_id = fields.UUID(dump_only=True)
    name = fields.String(dump_only=True)
    color = fields.String(dump_only=True)
    created_at = fields.DateTime(format="iso", dump_only=True)
    updated_at = fields.DateTime(format="iso", dump_only=True)
