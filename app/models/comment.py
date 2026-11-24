"""SQLAlchemy model for the `comments` table.

See design.md "Data Models -> `comments`" and requirements.md Requirement 10
(Card Comments).
"""

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.extensions import db


class Comment(db.Model):
    """A timestamped note authored by a User on a Card."""

    __tablename__ = "comments"
    __table_args__ = (
        db.Index("idx_comments_card_id_created_at", "card_id", "created_at"),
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
    author_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    body = db.Column(db.String(2000), nullable=False)
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    card = db.relationship("Card", foreign_keys=[card_id])
    """Read-only link to the owning Card, used by `app/authorization.py`'s
    `derive_board_id` to reach `card.column.board_id` (Requirement 12.1).
    No backref: the reverse direction is not needed by this task."""

    def __repr__(self):
        return f"<Comment {self.id} card={self.card_id}>"
