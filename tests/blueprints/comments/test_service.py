"""Unit tests for `app/blueprints/comments/service.py`'s `edit_comment`
(the rest of the service is already covered indirectly elsewhere).

Exercises `edit_comment` directly against the test database (per the
`session` fixture in `conftest.py`).
"""

import pytest

from app.blueprints.comments import service as comment_service
from app.exceptions import (
    CommentEditForbiddenException,
    CommentNotFoundException,
    NotBoardMemberException,
)
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.card import Card
from app.models.column import BoardColumn
from app.models.comment import Comment
from app.models.user import User

_COUNTER = {"n": 0}


def _make_user(session, name="Test User"):
    _COUNTER["n"] += 1
    user = User(
        email=f"comment-service-user{_COUNTER['n']}@example.com",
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


def _make_card(session, board, user):
    column = BoardColumn(board_id=board.id, name="To Do", position=0, created_by=user.id)
    session.add(column)
    session.flush()
    card = Card(column_id=column.id, title="A Card", position=0, created_by=user.id)
    session.add(card)
    session.flush()
    return card


def _make_comment(session, card, author):
    comment = Comment(card_id=card.id, author_id=author.id, body="Original body")
    session.add(comment)
    session.flush()
    return comment


def test_edit_comment_updates_body_and_bumps_updated_at(session):
    author = _make_user(session)
    board = _make_board_with_membership(session, author)
    card = _make_card(session, board, author)
    comment = _make_comment(session, card, author)
    original_updated_at = comment.updated_at

    edited = comment_service.edit_comment(
        board.id, card.id, comment.id, {"body": "Edited body"}, author
    )

    assert edited.body == "Edited body"
    assert edited.updated_at >= original_updated_at


def test_edit_comment_rejects_non_author_board_member(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    other_member = _make_user(session)
    session.add(BoardMembership(board_id=board.id, user_id=other_member.id, role="member"))
    session.flush()
    card = _make_card(session, board, owner)
    comment = _make_comment(session, card, owner)

    with pytest.raises(CommentEditForbiddenException):
        comment_service.edit_comment(
            board.id, card.id, comment.id, {"body": "Hijacked"}, other_member
        )


def test_edit_comment_rejects_non_board_member(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    outsider = _make_user(session)
    card = _make_card(session, board, owner)
    comment = _make_comment(session, card, owner)

    with pytest.raises(NotBoardMemberException):
        comment_service.edit_comment(
            board.id, card.id, comment.id, {"body": "Nope"}, outsider
        )


def test_edit_comment_raises_not_found_for_unknown_comment(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    card = _make_card(session, board, owner)
    other_card = _make_card(session, board, owner)
    comment_on_other_card = _make_comment(session, other_card, owner)

    with pytest.raises(CommentNotFoundException):
        comment_service.edit_comment(
            board.id, card.id, comment_on_other_card.id, {"body": "Nope"}, owner
        )
