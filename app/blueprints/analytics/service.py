"""analytics_service: Board-level analytics and Done_Column designation.

See design.md "`analytics` blueprint — Analytics_Service (Requirement 20)"
and requirements.md Requirement 20 (Board Analytics).

`get_board_analytics` resolves the Board before authorization
(`BoardNotFoundException`, R20.7), then requires at least `viewer`
(R20.6), and computes every statistic via direct SQLAlchemy aggregate
queries joined through `columns` to scope them to the Board, rather than
from a separately maintained or cached aggregate (R20.12). `set_done_column`
and `clear_done_column` resolve their target(s) before authorization too,
and require at least `member` (R20.10).
"""

from datetime import datetime, timedelta, timezone

from sqlalchemy import func

from app.authorization import require_role
from app.exceptions import BoardNotFoundException, ColumnNotFoundException
from app.extensions import db
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.card import Card
from app.models.column import BoardColumn
from app.models.comment import Comment
from app.models.user import User

#: This_Week, per the Glossary: a rolling 168-hour (7 x 24 hour) window
#: ending at the current time, not a calendar week (R20.4, R20.2).
THIS_WEEK_HOURS = 168


def _get_board_or_404(board_id):
    """Loads a Board by id, raising `BoardNotFoundException` if missing (R20.7)."""
    board = db.session.get(Board, board_id)
    if board is None:
        raise BoardNotFoundException()
    return board


def _get_column_or_404(board_id, column_id):
    """Loads the Column by `column_id` scoped to `board_id`.

    Raises `ColumnNotFoundException` if it doesn't exist, or belongs to
    a different Board (R20.11).
    """
    column = BoardColumn.query.filter_by(id=column_id, board_id=board_id).first()
    if column is None:
        raise ColumnNotFoundException()
    return column


def get_board_analytics(board_id, current_user):
    """Returns `board_id`'s analytics: per-Column Card counts, the
    "completed This_Week" count, and per-member activity (R20.1-R20.5).

    Resolves the Board first (R20.7); requires at least `viewer` (R20.6).
    """
    _get_board_or_404(board_id)
    require_role(current_user, board_id, "viewer")

    week_start = datetime.now(timezone.utc) - timedelta(hours=THIS_WEEK_HOURS)

    columns = (
        BoardColumn.query.filter_by(board_id=board_id)
        .order_by(BoardColumn.position)
        .all()
    )
    card_counts_by_column = dict(
        db.session.query(Card.column_id, func.count(Card.id))
        .join(BoardColumn, Card.column_id == BoardColumn.id)
        .filter(BoardColumn.board_id == board_id)
        .group_by(Card.column_id)
        .all()
    )
    column_breakdown = [
        {
            "column_id": column.id,
            "name": column.name,
            "card_count": card_counts_by_column.get(column.id, 0),
        }
        for column in columns
    ]

    done_column = BoardColumn.query.filter_by(
        board_id=board_id, is_done_column=True
    ).first()
    completed_this_week = (
        Card.query.filter(
            Card.column_id == done_column.id,
            Card.column_entered_at >= week_start,
        ).count()
        if done_column is not None
        else 0  # R20.3: no Done_Column -> 0, not an error
    )

    members = (
        db.session.query(User.id, User.name)
        .join(BoardMembership, BoardMembership.user_id == User.id)
        .filter(BoardMembership.board_id == board_id)
        .all()
    )
    cards_created_by_user = dict(
        db.session.query(Card.created_by, func.count(Card.id))
        .join(BoardColumn, Card.column_id == BoardColumn.id)
        .filter(BoardColumn.board_id == board_id, Card.created_at >= week_start)
        .group_by(Card.created_by)
        .all()
    )
    cards_updated_by_user = dict(
        db.session.query(Card.updated_by, func.count(Card.id))
        .join(BoardColumn, Card.column_id == BoardColumn.id)
        .filter(
            BoardColumn.board_id == board_id,
            Card.updated_at >= week_start,
            Card.updated_by.isnot(None),
        )
        .group_by(Card.updated_by)
        .all()
    )
    comments_authored_by_user = dict(
        db.session.query(Comment.author_id, func.count(Comment.id))
        .join(Card, Comment.card_id == Card.id)
        .join(BoardColumn, Card.column_id == BoardColumn.id)
        .filter(BoardColumn.board_id == board_id, Comment.created_at >= week_start)
        .group_by(Comment.author_id)
        .all()
    )
    member_activity = [
        {
            "user_id": member.id,
            "name": member.name,
            "cards_created": cards_created_by_user.get(member.id, 0),
            "cards_updated": cards_updated_by_user.get(member.id, 0),
            "comments_authored": comments_authored_by_user.get(member.id, 0),
        }
        for member in members  # every current member, including all-zero ones (R20.5)
    ]

    return {
        "columns": column_breakdown,
        "completed_this_week": completed_this_week,
        "member_activity": member_activity,
    }


def set_done_column(board_id, column_id, current_user):
    """Designates the Column identified by `column_id` as `board_id`'s
    Done_Column (R20.8).

    Resolves the Column against `board_id` first (R20.11, which also
    covers a nonexistent `board_id`: no Column can belong to one), before
    authorization; requires at least `member` (R20.10). Clears
    `is_done_column` on every other Column on the Board within the same
    transaction, so a Board has at most one Done_Column at a time (R20.8,
    Property 40).
    """
    column = _get_column_or_404(board_id, column_id)
    require_role(current_user, board_id, "member")

    BoardColumn.query.filter(
        BoardColumn.board_id == board_id, BoardColumn.id != column_id
    ).update({"is_done_column": False})
    column.is_done_column = True
    column.updated_by = current_user.id
    db.session.commit()
    return column


def clear_done_column(board_id, current_user):
    """Clears `board_id`'s Done_Column designation, if any (R20.9).

    Has no narrower resource to resolve (unlike `set_done_column`), so
    resolves the Board directly first (R20.7); requires at least
    `member` (R20.10). A no-op, not an error, when the Board has no
    Done_Column already — R20.9 only asks for the Board to end up with
    none, which is already true in that case.
    """
    _get_board_or_404(board_id)
    require_role(current_user, board_id, "member")

    BoardColumn.query.filter_by(board_id=board_id, is_done_column=True).update(
        {"is_done_column": False}
    )
    db.session.commit()
