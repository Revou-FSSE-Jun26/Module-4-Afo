"""SQLAlchemy model for the `board_memberships` table.

See design.md "Data Models -> `board_memberships`" and requirements.md
Requirements 3 (Board Management) and 4 (Board Membership Management).
"""

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import ENUM, UUID
from sqlalchemy.sql import func

from app.extensions import db

board_role = ENUM(
    "owner",
    "member",
    "viewer",
    name="board_role",
)


class BoardMembership(db.Model):
    """A User's role-scoped membership on a Board."""

    __tablename__ = "board_memberships"
    __table_args__ = (
        db.UniqueConstraint(
            "board_id", "user_id", name="uq_board_memberships_board_id_user_id"
        ),
        db.Index("idx_board_memberships_user_id", "user_id"),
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
    user_id = db.Column(
        UUID(as_uuid=True),
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    role = db.Column(board_role, nullable=False)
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
        return f"<BoardMembership {self.id} board={self.board_id} user={self.user_id} role={self.role}>"
