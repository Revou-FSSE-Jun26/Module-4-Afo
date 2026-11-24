"""Unit tests for `app/blueprints/columns/service.py` (Column_Service).

Exercises the service functions directly against the test database (per
the `session` fixture in `conftest.py`), rather than through HTTP, since
the `columns` routes (Task 11.4) aren't implemented yet.

See tasks.md Task 11.3 and requirements.md Requirement 6 (Column
Reordering).
"""

import pytest
from marshmallow import ValidationError

from app.blueprints.columns import service as column_service
from app.exceptions import InsufficientRoleException, StalePositionException
from app.extensions import db
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.column import BoardColumn
from app.models.user import User

_COUNTER = {"n": 0}


def _make_user(session, name="Test User"):
    _COUNTER["n"] += 1
    user = User(
        email=f"user{_COUNTER['n']}@example.com",
        password_hash="hashed",
        name=name,
    )
    session.add(user)
    session.flush()
    return user


def _make_board_with_membership(session, owner, role="owner"):
    board = Board(name="Existing Board", created_by=owner.id)
    session.add(board)
    session.flush()
    session.add(BoardMembership(board_id=board.id, user_id=owner.id, role=role))
    session.flush()
    return board


def _make_columns(session, board, user, count):
    """Creates `count` Columns on `board` at positions `0, 1, 2, ...`."""
    columns = [
        BoardColumn(
            board_id=board.id,
            name=f"Column {i}",
            position=i,
            created_by=user.id,
        )
        for i in range(count)
    ]
    session.add_all(columns)
    session.flush()
    return columns


def _ordered_ids(board_id):
    columns = (
        BoardColumn.query.filter_by(board_id=board_id)
        .order_by(BoardColumn.position)
        .all()
    )
    return [c.id for c in columns]


def test_reorder_column_moves_to_front(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    a, b, c = _make_columns(session, board, owner, 3)

    column_service.reorder_column(
        board.id, c.id, {"target_position": 0, "version": c.version}, owner
    )

    assert _ordered_ids(board.id) == [c.id, a.id, b.id]


def test_reorder_column_moves_to_middle(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    a, b, c = _make_columns(session, board, owner, 3)

    column_service.reorder_column(
        board.id, a.id, {"target_position": 1, "version": a.version}, owner
    )

    assert _ordered_ids(board.id) == [b.id, a.id, c.id]


def test_reorder_column_moves_to_end(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    a, b, c = _make_columns(session, board, owner, 3)

    column_service.reorder_column(
        board.id, a.id, {"target_position": 2, "version": a.version}, owner
    )

    assert _ordered_ids(board.id) == [b.id, c.id, a.id]


def test_reorder_column_increments_version(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    a, b = _make_columns(session, board, owner, 2)

    updated = column_service.reorder_column(
        board.id, b.id, {"target_position": 0, "version": b.version}, owner
    )

    assert updated.version == 1


def test_reorder_column_rejects_stale_version(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    a, b, c = _make_columns(session, board, owner, 3)

    with pytest.raises(StalePositionException):
        column_service.reorder_column(
            board.id, a.id, {"target_position": 2, "version": a.version + 1}, owner
        )

    # No position changes on a rejected stale-version request (R6.3).
    assert _ordered_ids(board.id) == [a.id, b.id, c.id]


def test_reorder_column_rejects_out_of_range_target_position(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    a, b, c = _make_columns(session, board, owner, 3)

    with pytest.raises(ValidationError):
        column_service.reorder_column(
            board.id, a.id, {"target_position": 3, "version": a.version}, owner
        )

    assert _ordered_ids(board.id) == [a.id, b.id, c.id]


def test_reorder_column_rejects_viewer(session):
    owner = _make_user(session)
    viewer = _make_user(session)
    board = _make_board_with_membership(session, owner)
    session.add(BoardMembership(board_id=board.id, user_id=viewer.id, role="viewer"))
    session.flush()
    a, b = _make_columns(session, board, owner, 2)

    with pytest.raises(InsufficientRoleException):
        column_service.reorder_column(
            board.id, a.id, {"target_position": 1, "version": a.version}, viewer
        )

    assert _ordered_ids(board.id) == [a.id, b.id]
