"""board_service: Board CRUD operations.

See design.md "`boards` blueprint — Board_Service" and requirements.md
Requirement 3 (Board Management). Returns ORM objects (or, for `get_board`,
a Board with plain-attribute `columns`/`cards` lists attached); schema-based
serialization happens only at the route layer (Task 8.3), per
`backend.md`'s separation between services and routes.

`get_board` also attaches each Card's `is_stale`/`days_in_column`/
`label_ids`/`comment_count` (`board-detail-nested-fields` bugfix), batched
across the whole Board in a constant number of additional queries — see
that function's own docstring.
"""

from datetime import datetime, timezone

from sqlalchemy import func

from app.authorization import require_role
from app.blueprints.cards.service import compute_staleness
from app.exceptions import BoardNotFoundException
from app.extensions import db
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.card import Card
from app.models.card_label import CardLabel
from app.models.column import BoardColumn
from app.models.comment import Comment


def _get_board_or_404(board_id):
    """Load a Board by id, raising `BoardNotFoundException` if missing (R3.8)."""
    board = db.session.get(Board, board_id)
    if board is None:
        raise BoardNotFoundException()
    return board


def create_board(data, current_user):
    """Create a Board for `current_user`, who becomes its `owner` (R3.1).

    The Board and its owner BoardMembership are created in the same
    transaction so a Board is never persisted without a membership for its
    creator.
    """
    board = Board(name=data["name"], created_by=current_user.id)
    db.session.add(board)
    db.session.flush()  # assigns board.id for the membership FK below

    membership = BoardMembership(
        board_id=board.id, user_id=current_user.id, role="owner"
    )
    db.session.add(membership)
    db.session.commit()
    return board


def list_boards(current_user):
    """Return every Board `current_user` has a BoardMembership on (R3.2).

    Returns an empty list when the User has no BoardMembership.
    """
    return (
        Board.query.join(BoardMembership, BoardMembership.board_id == Board.id)
        .filter(BoardMembership.user_id == current_user.id)
        .all()
    )


def get_board(board_id, current_user):
    """Return a Board with its Columns ordered by `position` and each
    Column's (non-deleted) Cards ordered by `order` (R3.3).

    Raises `BoardNotFoundException` if `board_id` doesn't exist (R3.8),
    then `require_role(..., "viewer")`, which raises
    `NotBoardMemberException` if `current_user` has no membership on the
    Board (R3.4). Columns and each Column's Cards are queried explicitly
    ordered by `position`/`order` respectively (rather than relying on
    relationship/insertion order) and attached as plain `columns`/`cards`
    attributes for the route layer's `BoardDetailResponseSchema` to
    serialize.

    Each Card also gets `is_stale`/`days_in_column` (from
    `card_service.compute_staleness`) and `label_ids`/`comment_count`
    attached, the same way `card_service.get_card` computes them for the
    single-Card detail endpoint — but via exactly one `CardLabel` query and
    one grouped/counted `Comment` query across every Card on the Board,
    instead of one of each per Card, so the query count stays constant
    regardless of how many Cards the Board has (`board-detail-nested-fields`
    bugfix). `BoardColumn.version` needs no such computation here; it is
    already a real model column, exposed purely via the schema (Task 3.1).
    """
    board = _get_board_or_404(board_id)
    require_role(current_user, board.id, "viewer")

    columns = (
        BoardColumn.query.filter_by(board_id=board.id)
        .order_by(BoardColumn.position)
        .all()
    )

    column_ids = [column.id for column in columns]
    cards_by_column = {column_id: [] for column_id in column_ids}
    if column_ids:
        cards = (
            Card.query.filter(
                Card.column_id.in_(column_ids), Card.deleted_at.is_(None)
            )
            .order_by(Card.order)
            .all()
        )
        for card in cards:
            cards_by_column[card.column_id].append(card)

    card_ids = [card.id for cards in cards_by_column.values() for card in cards]
    label_ids_by_card = {}
    comment_count_by_card = {}
    if card_ids:
        for row in CardLabel.query.filter(CardLabel.card_id.in_(card_ids)).all():
            label_ids_by_card.setdefault(row.card_id, []).append(row.label_id)

        comment_counts = (
            db.session.query(Comment.card_id, func.count())
            .filter(Comment.card_id.in_(card_ids))
            .group_by(Comment.card_id)
            .all()
        )
        comment_count_by_card = dict(comment_counts)

    now = datetime.now(timezone.utc)
    for column in columns:
        column.cards = cards_by_column[column.id]
        for card in column.cards:
            is_stale, days_in_column = compute_staleness(card.column_entered_at, now)
            card.is_stale = is_stale
            card.days_in_column = days_in_column
            card.label_ids = label_ids_by_card.get(card.id, [])
            card.comment_count = comment_count_by_card.get(card.id, 0)
    board.columns = columns

    return board


def update_board(board_id, data, current_user):
    """Rename a Board (R3.5).

    Raises `BoardNotFoundException` if `board_id` doesn't exist (R3.8),
    then `require_role(..., "owner")`, which raises
    `InsufficientRoleException` for a `member`/`viewer` requester (R3.6).
    """
    board = _get_board_or_404(board_id)
    require_role(current_user, board.id, "owner")

    board.name = data["name"]
    db.session.commit()
    return board


def delete_board(board_id, current_user):
    """Delete a Board (R3.7).

    Raises `BoardNotFoundException` if `board_id` doesn't exist (R3.8),
    then `require_role(..., "owner")`, which raises
    `InsufficientRoleException` for a `member`/`viewer` requester (R3.6).
    Deleting the Board row cascades, via each table's FK `ON DELETE
    CASCADE`, to its Columns, Cards, Labels, Comments, Attachments, and
    BoardMemberships without further application code.
    """
    board = _get_board_or_404(board_id)
    require_role(current_user, board.id, "owner")

    db.session.delete(board)
    db.session.commit()
