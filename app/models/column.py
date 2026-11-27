"""SQLAlchemy model for the `columns` table.

See design.md "Data Models -> `columns`" and requirements.md Requirements 5
(Column Management) and 6 (Column Reordering).

The model class is named ``BoardColumn`` (mapped to the ``columns`` table)
rather than ``Column`` to avoid shadowing/clashing with SQLAlchemy's own
``sqlalchemy.Column`` construct, which many modules in this codebase (and
any future code importing both) may need to reference directly.
"""

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.extensions import db


class BoardColumn(db.Model):
    """A named, ordered stage within a Board that contains an ordered set of Cards."""

    __tablename__ = "columns"
    __table_args__ = (
        db.CheckConstraint(
            "position >= 0", name="ck_columns_position_non_negative"
        ),
        db.Index("idx_columns_board_id_position", "board_id", "position"),
        db.Index(
            "uq_columns_board_id_done_column",
            "board_id",
            unique=True,
            postgresql_where=db.text("is_done_column"),
        ),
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
    name = db.Column(db.String(255), nullable=False)
    position = db.Column(db.Numeric, nullable=False)
    version = db.Column(db.Integer, nullable=False, server_default=text("0"))
    is_done_column = db.Column(db.Boolean, nullable=False, server_default=text("false"))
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

    def __repr__(self):
        return f"<BoardColumn {self.id} {self.name}>"
