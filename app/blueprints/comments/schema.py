"""Marshmallow schemas for the `comments` blueprint (Comment_Service).

See design.md "`comments` blueprint — Comment_Service" and requirements.md
Requirement 10 (Comment Management).

`AddCommentSchema` validates only the request shape (R10.5: `body` present,
1-2000 chars, not whitespace-only); `comment_service` (Task 16.2) is
responsible for the business rules that depend on existing data, such as
recording the submitting User as author and the creation timestamp (R10.1).
"""

from marshmallow import Schema, ValidationError, fields, validate


def _not_whitespace_only(value):
    """Rejects a body that consists only of whitespace (R10.5).

    `validate.Length` already rejects an empty string; this catches the
    remaining case (e.g. `"   "`) that `Length` alone would accept.
    """
    if not value.strip():
        raise ValidationError("Body must not consist only of whitespace.")


class AddCommentSchema(Schema):
    """Request body for
    `POST /api/boards/<board_id>/cards/<card_id>/comments` (R10.5).
    """

    body = fields.String(
        required=True,
        validate=[validate.Length(min=1, max=2000), _not_whitespace_only],
    )


class UpdateCommentSchema(Schema):
    """Request body for
    `PATCH /api/boards/<board_id>/cards/<card_id>/comments/<comment_id>`.

    Same shape/validation as `AddCommentSchema`: `body` is required (an
    edit always replaces the full text, there is no partial update).
    """

    body = fields.String(
        required=True,
        validate=[validate.Length(min=1, max=2000), _not_whitespace_only],
    )


class CommentResponseSchema(Schema):
    """Serializes a `Comment` for API responses.

    `id`/`card_id`/`author_id` as UUIDs, `body` as a string,
    `created_at`/`updated_at` as ISO 8601 UTC, per `backend.md` Section
    2a's fixed serialization formats.
    """

    id = fields.UUID(dump_only=True)
    card_id = fields.UUID(dump_only=True)
    author_id = fields.UUID(dump_only=True)
    body = fields.String(dump_only=True)
    created_at = fields.DateTime(format="iso", dump_only=True)
    updated_at = fields.DateTime(format="iso", dump_only=True)
