"""Marshmallow schemas for the `attachments` blueprint (Attachment_Service).

See design.md "`attachments` blueprint — Attachment_Service" and
requirements.md Requirement 11 (Attachment Management).

File upload in Flask arrives via `request.files` (multipart/form-data), not
a JSON body, so `AddAttachmentSchema` validates only the metadata fields the
route extracts from the upload before handing them to `attachment_service`
(Task 17.2): `filename` present and at most 255 chars (R11.6). It
intentionally does NOT validate the uploaded file's byte size itself —
Marshmallow has no declarative way to inspect a file stream's length. Use
`validate_file_size` for that once the route has read the actual size,
mirroring the `ck_attachments_file_size_bytes` check constraint already on
the `Attachment` model (`app/models/attachment.py`):
`file_size_bytes > 0 AND file_size_bytes <= 10485760`.
"""

from marshmallow import Schema, ValidationError, fields, validate

MAX_ATTACHMENT_SIZE_BYTES = 10485760
"""Maximum allowed Attachment file size in bytes (10 MB), per R11.6 and the
`ck_attachments_file_size_bytes` check constraint on the `Attachment` model.
"""


def validate_file_size(file_size_bytes):
    """Rejects a file size that is not positive or exceeds 10 MB (R11.6).

    Mirrors the `ck_attachments_file_size_bytes` check constraint on the
    `Attachment` model (`file_size_bytes > 0 AND file_size_bytes <=
    10485760`). Called by `attachment_service.add_attachment` (Task 17.2)
    after reading the uploaded file's actual size, since Marshmallow alone
    cannot validate a stream's byte length declaratively.
    """
    if file_size_bytes is None or file_size_bytes <= 0:
        raise ValidationError("File must not be empty.")
    if file_size_bytes > MAX_ATTACHMENT_SIZE_BYTES:
        raise ValidationError("File must be at most 10 MB.")


class AddAttachmentSchema(Schema):
    """Request metadata for
    `POST /api/boards/<board_id>/cards/<card_id>/attachments` (R11.1, R11.6).

    Validates only `filename` (present, 1-255 chars). The uploaded file
    itself (presence and size) is validated separately: `attachment_service`
    (Task 17.2) checks the file is present and calls `validate_file_size`
    against its actual byte size.
    """

    filename = fields.String(required=True, validate=validate.Length(min=1, max=255))


class AttachmentResponseSchema(Schema):
    """Serializes an `Attachment` for API responses.

    `id`/`card_id`/`uploaded_by` as strings, `filename` as a string,
    `file_size_bytes` as an integer, `created_at` as ISO 8601 UTC, per
    `backend.md` Section 2a's fixed serialization formats. `storage_key` is
    intentionally omitted: it must never be serialized (Task 17.6).
    """

    id = fields.UUID(dump_only=True)
    card_id = fields.UUID(dump_only=True)
    uploaded_by = fields.UUID(dump_only=True)
    filename = fields.String(dump_only=True)
    file_size_bytes = fields.Integer(dump_only=True)
    created_at = fields.DateTime(format="iso", dump_only=True)
