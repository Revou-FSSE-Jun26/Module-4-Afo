"""SQLAlchemy model for the `card_labels` junction table.

See design.md "Data Models -> `card_labels`" and requirements.md Requirement 9
(Label Management and Assignment).
"""

from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.extensions import db


class CardLabel(db.Model):
    """A Label's assignment to a Card (many-to-many junction row)."""

    __tablename__ = "card_labels"
    __table_args__ = (
        db.Index("idx_card_labels_label_id", "label_id"),
    )

    card_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("cards.id", ondelete="CASCADE"),
        primary_key=True,
    )
    label_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("labels.id", ondelete="CASCADE"),
        primary_key=True,
    )
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    def __repr__(self):
        return f"<CardLabel card={self.card_id} label={self.label_id}>"
