"""Business logic for the `attachments` blueprint (Attachment_Service).

See design.md "`attachments` blueprint — Attachment_Service" and
requirements.md Requirement 11 (Attachment Management).

Per R12.2 ("not-found before authorization"), every function resolves
its target resource against `board_id`/`card_id` first, before checking
the caller's role. The attachments routes have no `column_id` path
segment, so the Card is resolved by joining through its Column to
`board_id`, mirroring `cards/service.py`'s `_get_card_by_board_or_404`.
"""

from app.authorization import require_role
from app.blueprints.attachments.schema import validate_file_size
from app.exceptions import AttachmentNotFoundException, CardNotFoundException
from app.extensions import db
from app.models.attachment import Attachment
from app.models.card import Card
from app.models.column import BoardColumn


class StorageBackend:
    """Minimal storage interface; a real implementation (e.g. S3) is swapped
    in via dependency injection. Tests substitute a fake/mock.
    """

    def save(self, filename, file_obj):
        """Persists `file_obj`'s contents and returns a `storage_key`."""
        raise NotImplementedError

    def delete(self, storage_key):
        """Removes the stored object identified by `storage_key`."""
        raise NotImplementedError


class LocalStorageBackend(StorageBackend):
    """Default `StorageBackend`.

    No project-level file storage is configured yet (see
    `app/config.py`), and tests mock this interface directly, so this
    implementation only needs to satisfy the interface, not durably
    persist files — it derives a `storage_key` from the filename without
    writing any bytes. A real backend (e.g. S3) replaces this via the
    `storage_backend` parameter/singleton below.
    """

    def save(self, filename, file_obj):
        return f"local/{filename}"

    def delete(self, storage_key):
        pass


default_storage_backend = LocalStorageBackend()
"""Module-level singleton used by `add_attachment`/`delete_attachment` when
no `storage_backend` is supplied. Tests substitute a fake/mock instance via
the `storage_backend` parameter instead of monkeypatching this singleton.
"""


def _get_card_or_404(board_id, card_id):
    """Loads the Card by `card_id`, joining through its Column to confirm
    it belongs to `board_id`.

    Mirrors `cards/service.py`'s `_get_card_by_board_or_404`, since the
    attachments routes have no `column_id` path segment. Raises
    `CardNotFoundException` if it doesn't exist, or its Column doesn't
    belong to `board_id` (R12.2).
    """
    card = (
        Card.query.join(BoardColumn, Card.column_id == BoardColumn.id)
        .filter(Card.id == card_id, BoardColumn.board_id == board_id)
        .first()
    )
    if card is None:
        raise CardNotFoundException()
    return card


def _get_attachment_or_404(board_id, card_id, attachment_id):
    """Loads the Attachment by `attachment_id`, scoped to both `card_id`
    and (transitively, via Card -> Column) `board_id`.

    Raises `AttachmentNotFoundException` if it doesn't exist, belongs to
    a different Card, or `card_id` itself doesn't belong to `board_id`
    (R11.5, R12.2).
    """
    attachment = (
        Attachment.query.join(Card, Attachment.card_id == Card.id)
        .join(BoardColumn, Card.column_id == BoardColumn.id)
        .filter(
            Attachment.id == attachment_id,
            Attachment.card_id == card_id,
            BoardColumn.board_id == board_id,
        )
        .first()
    )
    if attachment is None:
        raise AttachmentNotFoundException()
    return attachment


def add_attachment(
    board_id, card_id, filename, file_obj, file_size_bytes, current_user, storage_backend=None
):
    """Adds an Attachment to the Card identified by `card_id` on
    `board_id` (R11.1).

    Resolves the Card first (R12.2); requires at least `member` (R11.4).
    Validates `file_size_bytes` via `validate_file_size` (rejects
    non-positive or >10 MB sizes, R11.6), then persists `file_obj`
    through `storage_backend` (or `default_storage_backend`) to obtain a
    `storage_key`. Records `current_user` as the uploader; the upload
    timestamp comes from the `Attachment` model's `created_at`
    `server_default`.
    """
    _get_card_or_404(board_id, card_id)
    require_role(current_user, board_id, "member")

    validate_file_size(file_size_bytes)

    backend = storage_backend or default_storage_backend
    storage_key = backend.save(filename, file_obj)

    attachment = Attachment(
        card_id=card_id,
        uploaded_by=current_user.id,
        filename=filename,
        file_size_bytes=file_size_bytes,
        storage_key=storage_key,
    )
    db.session.add(attachment)
    db.session.commit()
    return attachment


def list_attachments(board_id, card_id, current_user):
    """Returns the Card identified by `card_id`'s Attachments, ordered by
    upload timestamp ascending (R11.2).

    Resolves the Card first (R12.2); requires at least `viewer` (R11.2
    "any Role").
    """
    _get_card_or_404(board_id, card_id)
    require_role(current_user, board_id, "viewer")

    return (
        Attachment.query.filter_by(card_id=card_id)
        .order_by(Attachment.created_at)
        .all()
    )


def delete_attachment(board_id, card_id, attachment_id, current_user, storage_backend=None):
    """Deletes the Attachment identified by `attachment_id` on
    `card_id`/`board_id`, together with its stored file (R11.3).

    Resolves the Attachment first (R11.5, R12.2); requires at least
    `member` (R11.4). Deletes and commits the DB row first, then removes
    the stored object via `storage_backend` (or
    `default_storage_backend`) — so a failure between the two steps
    leaves at worst an orphaned stored object, never a DB row pointing
    at a file that's already gone.
    """
    attachment = _get_attachment_or_404(board_id, card_id, attachment_id)
    require_role(current_user, board_id, "member")

    storage_key = attachment.storage_key
    db.session.delete(attachment)
    db.session.commit()

    backend = storage_backend or default_storage_backend
    backend.delete(storage_key)
