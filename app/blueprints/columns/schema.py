"""Marshmallow schemas for the `columns` blueprint (Column_Service).

See design.md "`columns` blueprint — Column_Service" and requirements.md
Requirements 5 (Column Management) and 6 (Column Reordering).

`CreateColumnSchema`/`RenameColumnSchema` validate only the request shape
(R5.6: `name` present, 1-255 chars, not whitespace-only); `column_service`
(Tasks 11.2/11.3) is responsible for the business rules that depend on
existing data, such as where a new Column's `position` lands or whether a
Column belongs to the path's Board.

`ReorderColumnSchema` validates that `target_position` is a present,
non-negative integer and that `version` is present (R6.5). It intentionally
does NOT check `target_position` against the Board's current Column count:
that upper bound is data-dependent (it changes as Columns are added/removed)
and is enforced by `column_service.reorder_column` (Task 11.3), which also
uses `version` for optimistic-locking conflict detection (R6.3).
"""

from marshmallow import Schema, ValidationError, fields, validate


def _not_whitespace_only(value):
    """Rejects a name that consists only of whitespace (R5.6).

    `validate.Length` already rejects an empty string; this catches the
    remaining case (e.g. `"   "`) that `Length` alone would accept.
    """
    if not value.strip():
        raise ValidationError("Name must not consist only of whitespace.")


class CreateColumnSchema(Schema):
    """Request body for `POST /api/boards/<board_id>/columns` (R5.1)."""

    name = fields.String(
        required=True,
        validate=[validate.Length(min=1, max=255), _not_whitespace_only],
    )


class RenameColumnSchema(Schema):
    """Request body for `PATCH /api/boards/<board_id>/columns/<column_id>` (R5.2)."""

    name = fields.String(
        required=True,
        validate=[validate.Length(min=1, max=255), _not_whitespace_only],
    )


class ReorderColumnSchema(Schema):
    """Request body for
    `PATCH /api/boards/<board_id>/columns/<column_id>/position` (R6.1, R6.5).
    """

    # `strict=True` rejects a float/numeric-string `target_position` (e.g.
    # `1.5`) instead of silently truncating it, per R6.5's "is not an
    # integer" rejection case.
    target_position = fields.Integer(
        required=True, strict=True, validate=validate.Range(min=0)
    )
    version = fields.Integer(required=True, strict=True, validate=validate.Range(min=0))


class ColumnResponseSchema(Schema):
    """Serializes a `BoardColumn` for API responses.

    `id`/`board_id` as strings, `position` as a string (it is a SQL
    `NUMERIC`), `created_at`/`updated_at` as ISO 8601 UTC, per
    `backend.md` Section 2a's fixed serialization formats.
    """

    id = fields.UUID(dump_only=True)
    board_id = fields.UUID(dump_only=True)
    name = fields.String(dump_only=True)
    position = fields.Decimal(as_string=True, dump_only=True)
    version = fields.Integer(dump_only=True)
    is_done_column = fields.Boolean(dump_only=True)
    created_at = fields.DateTime(format="iso", dump_only=True)
    updated_at = fields.DateTime(format="iso", dump_only=True)
