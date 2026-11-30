"""SQLAlchemy model for the `cards` table.

See design.md "Data Models -> `cards`" and requirements.md Requirements 7
(Card Management), 8 (Card Movement and Reordering), and 13 (Card Staleness).
"""

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.extensions import db


class Card(db.Model):
    """A unit of work belonging to a Column, optionally labeled, commented on, and attached to."""

    __tablename__ = "cards"
    __table_args__ = (
        db.CheckConstraint(
            '"order" >= 0', name="ck_cards_order_non_negative"
        ),
        db.Index("idx_cards_column_id_order", "column_id", "order"),
        db.Index("idx_cards_assignee_id", "assignee_id"),
    )

    id = db.Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuidv7()"),
    )
    column_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("columns.id", ondelete="CASCADE"),
        nullable=False,
    )
    title = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text, nullable=True)
    due_date = db.Column(db.Date, nullable=True)
    order = db.Column(db.Float, nullable=False)
    version = db.Column(db.Integer, nullable=False, server_default=text("0"))
    column_entered_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    assignee_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_by = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    updated_by = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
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
    deleted_at = db.Column(db.DateTime(timezone=True), nullable=True)

    column = db.relationship("BoardColumn", foreign_keys=[column_id])
    """Read-only link to the owning BoardColumn, used by
    `app/authorization.py`'s `derive_board_id` to reach `column.board_id`
    (Requirement 12.1). No backref: the reverse direction is not needed by
    this task."""

    def __repr__(self):
        return f"<Card {self.id} {self.title}>"
