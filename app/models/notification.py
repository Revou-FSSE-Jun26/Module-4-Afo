"""SQLAlchemy model for the `notifications` table.

See design.md "Data Models -> `notifications`" and requirements.md
Requirement 17 (Notifications).
"""

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.extensions import db

#: The Notification types this version generates, per design.md's
#: `ck_notifications_type` check constraint. A `VARCHAR` + `CHECK`, not a
#: native `ENUM`, since this set is expected to grow (same precedent as
#: `labels.color`).
ALLOWED_NOTIFICATION_TYPES = (
    "comment_added",
    "card_assigned",
    "board_invite",
    "card_due_soon",
    "card_stale",
)


class Notification(db.Model):
    """A persisted, per-User record generated from another service's event."""

    __tablename__ = "notifications"
    __table_args__ = (
        db.CheckConstraint(
            "type IN ('comment_added','card_assigned','board_invite',"
            "'card_due_soon','card_stale')",
            name="ck_notifications_type",
        ),
        db.Index("idx_notifications_user_id_created_at", "user_id", "created_at"),
        db.Index("idx_notifications_user_id_is_read", "user_id", "is_read"),
        db.Index("idx_notifications_card_id_type", "card_id", "type"),
    )

    id = db.Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuidv7()"),
    )
    user_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    type = db.Column(db.String(20), nullable=False)
    message = db.Column(db.Text, nullable=False)
    board_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("boards.id", ondelete="CASCADE"),
        nullable=False,
    )
    card_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("cards.id", ondelete="SET NULL"),
        nullable=True,
    )
    actor_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    is_read = db.Column(db.Boolean, nullable=False, server_default=text("false"))
    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    def __repr__(self):
        return f"<Notification {self.id} user={self.user_id} type={self.type}>"
