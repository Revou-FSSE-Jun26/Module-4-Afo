"""SQLAlchemy model for the `labels` table.

See design.md "Data Models -> `labels`" and requirements.md Requirement 9
(Label Management and Assignment).
"""

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.extensions import db

ALLOWED_LABEL_COLORS = (
    "gray",
    "red",
    "orange",
    "yellow",
    "green",
    "blue",
    "purple",
)


class Label(db.Model):
    """A named, colored tag scoped to a Board that can be assigned to Cards."""

    __tablename__ = "labels"
    __table_args__ = (
        db.CheckConstraint(
            "color IN ('gray','red','orange','yellow','green','blue','purple')",
            name="ck_labels_color",
        ),
        db.Index("idx_labels_board_id", "board_id"),
    )

    id = db.Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuidv7()"),
    )
    board_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("boards.id", ondelete="CASCADE"),
        nullable=False,
    )
    name = db.Column(db.String(50), nullable=False)
    color = db.Column(db.String(20), nullable=False)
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

    def __repr__(self):
        return f"<Label {self.id} {self.name}>"
