"""SQLAlchemy model for the `attachments` table.

See design.md "Data Models -> `attachments`" and requirements.md Requirement
11 (Attachment Management).
"""

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.extensions import db


class Attachment(db.Model):
    """A reference to an uploaded file associated with a Card."""

    __tablename__ = "attachments"
    __table_args__ = (
        db.CheckConstraint(
            "file_size_bytes > 0 AND file_size_bytes <= 10485760",
            name="ck_attachments_file_size_bytes",
        ),
        db.Index("idx_attachments_card_id_created_at", "card_id", "created_at"),
    )

    id = db.Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuidv7()"),
    )
    card_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("cards.id", ondelete="CASCADE"),
        nullable=False,
    )
    uploaded_by = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    filename = db.Column(db.String(255), nullable=False)
    file_size_bytes = db.Column(db.Integer, nullable=False)
    storage_key = db.Column(db.Text, nullable=False)
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    card = db.relationship("Card", foreign_keys=[card_id])
    """Read-only link to the owning Card, used by `app/authorization.py`'s
    `derive_board_id` to reach `card.column.board_id` (Requirement 12.1).
    No backref: the reverse direction is not needed by this task."""

    def __repr__(self):
        return f"<Attachment {self.id} {self.filename}>"
