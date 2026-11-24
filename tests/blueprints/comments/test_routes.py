"""Integration tests for the `comments` blueprint's new edit route
(`PATCH /api/boards/<board_id>/cards/<card_id>/comments/<comment_id>`).

Exercises it end-to-end through `app.test_client()`, complementing the
service-level tests in `test_service.py`.
"""

from app.extensions import generate_token
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.card import Card
from app.models.column import BoardColumn
from app.models.user import User

_COUNTER = {"n": 0}


def _make_user(session, name="Test User"):
    _COUNTER["n"] += 1
    user = User(
        email=f"comment-route-user{_COUNTER['n']}@example.com",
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


def _auth_headers(user):
    return {"Authorization": f"Bearer {generate_token(user.id)}"}


def test_edit_comment_returns_200_with_refreshed_updated_at(app, session):
    author = _make_user(session)
    board = _make_board_with_membership(session, author)
    card = _make_card(session, board, author)
    client = app.test_client()
    headers = _auth_headers(author)

    create_response = client.post(
        f"/api/boards/{board.id}/cards/{card.id}/comments",
        json={"body": "Original"},
        headers=headers,
    )
    comment = create_response.get_json()["data"]

    response = client.patch(
        f"/api/boards/{board.id}/cards/{card.id}/comments/{comment['id']}",
        json={"body": "Edited"},
        headers=headers,
    )

    assert response.status_code == 200
    body = response.get_json()["data"]
    assert body["body"] == "Edited"
    assert body["updated_at"] >= comment["created_at"]


def test_edit_comment_rejects_empty_body(app, session):
    author = _make_user(session)
    board = _make_board_with_membership(session, author)
    card = _make_card(session, board, author)
    client = app.test_client()
    headers = _auth_headers(author)
    comment = client.post(
        f"/api/boards/{board.id}/cards/{card.id}/comments",
        json={"body": "Original"},
        headers=headers,
    ).get_json()["data"]

    response = client.patch(
        f"/api/boards/{board.id}/cards/{card.id}/comments/{comment['id']}",
        json={"body": "   "},
        headers=headers,
    )

    assert response.status_code == 400


def test_edit_comment_rejects_non_author(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    card = _make_card(session, board, owner)
    other_member = _make_user(session)
    session.add(BoardMembership(board_id=board.id, user_id=other_member.id, role="member"))
    session.flush()
    client = app.test_client()
    comment = client.post(
        f"/api/boards/{board.id}/cards/{card.id}/comments",
        json={"body": "Original"},
        headers=_auth_headers(owner),
    ).get_json()["data"]

    response = client.patch(
        f"/api/boards/{board.id}/cards/{card.id}/comments/{comment['id']}",
        json={"body": "Hijacked"},
        headers=_auth_headers(other_member),
    )

    assert response.status_code == 403


def test_edit_comment_returns_404_for_unknown_comment(app, session):
    author = _make_user(session)
    board = _make_board_with_membership(session, author)
    card = _make_card(session, board, author)
    client = app.test_client()

    response = client.patch(
        f"/api/boards/{board.id}/cards/{card.id}/comments/00000000-0000-0000-0000-000000000000",
        json={"body": "Nope"},
        headers=_auth_headers(author),
    )

    assert response.status_code == 404


def test_edit_comment_rejects_missing_authorization_header(app, session):
    author = _make_user(session)
    board = _make_board_with_membership(session, author)
    card = _make_card(session, board, author)
    client = app.test_client()
    comment = client.post(
        f"/api/boards/{board.id}/cards/{card.id}/comments",
        json={"body": "Original"},
        headers=_auth_headers(author),
    ).get_json()["data"]

    response = client.patch(
        f"/api/boards/{board.id}/cards/{card.id}/comments/{comment['id']}",
        json={"body": "Nope"},
    )

    assert response.status_code == 401
