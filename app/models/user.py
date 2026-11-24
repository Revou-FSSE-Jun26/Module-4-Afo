"""SQLAlchemy model for the `users` table.

See design.md "Data Models -> `users`" and requirements.md Requirements 1
(User Registration) and 2 (User Authentication).
"""

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import CITEXT, UUID
from sqlalchemy.sql import func

from app.extensions import db


class User(db.Model):
    """A registered account identified by a unique, case-insensitive email."""

    __tablename__ = "users"
    __table_args__ = (db.UniqueConstraint("email", name="uq_users_email"),)

    id = db.Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuidv7()"),
    )
    email = db.Column(CITEXT, nullable=False)
    password_hash = db.Column(db.Text, nullable=False)
    name = db.Column(db.String(100), nullable=False)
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
        return f"<User {self.id} {self.email}>"
