"""Shared SQLAlchemy models (one module per table).

Models are added starting in Task 2 (see tasks.md Task 2: Implement
database models and migrations for the core schema).

Every model must be imported here so Flask-Migrate's autogenerate can
discover it via `db.metadata`.
"""

from app.models.attachment import Attachment
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.card import Card
from app.models.card_label import CardLabel
from app.models.column import BoardColumn
from app.models.comment import Comment
from app.models.label import Label
from app.models.notification import Notification
from app.models.user import User

__all__ = [
    "Attachment",
    "Board",
    "BoardColumn",
    "BoardMembership",
    "Card",
    "CardLabel",
    "Comment",
    "Label",
    "Notification",
    "User",
]
