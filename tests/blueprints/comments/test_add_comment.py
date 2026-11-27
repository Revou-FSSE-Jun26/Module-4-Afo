"""Integration tests for the `comments` blueprint's add route
(`POST /api/boards/<board_id>/cards/<card_id>/comments`).

Exercises it end-to-end through `app.test_client()`, complementing the
edit-route tests in `test_routes.py` and the service-level tests in
`test_service.py`. Covers the 201 success path and the 400/401/403
failure cases per `add_comment`'s R10.1/R10.5/R10.6 behavior.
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
        email=f"add-comment-user{_COUNTER['n']}@example.com",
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


def test_add_comment_returns_201_with_comment_body(app, session):
    author = _make_user(session)
    board = _make_board_with_membership(session, author)
    card = _make_card(session, board, author)
    client = app.test_client()

    response = client.post(
        f"/api/boards/{board.id}/cards/{card.id}/comments",
        json={"body": "First comment"},
        headers=_auth_headers(author),
    )

    assert response.status_code == 201
    body = response.get_json()["data"]
    assert body["body"] == "First comment"
    assert body["card_id"] == str(card.id)
    assert body["author_id"] == str(author.id)
    assert body["created_at"] is not None


def test_add_comment_rejects_missing_body(app, session):
    author = _make_user(session)
    board = _make_board_with_membership(session, author)
    card = _make_card(session, board, author)
    client = app.test_client()

    response = client.post(
        f"/api/boards/{board.id}/cards/{card.id}/comments",
        json={},
        headers=_auth_headers(author),
    )

    assert response.status_code == 400


def test_add_comment_rejects_whitespace_only_body(app, session):
    author = _make_user(session)
    board = _make_board_with_membership(session, author)
    card = _make_card(session, board, author)
    client = app.test_client()

    response = client.post(
        f"/api/boards/{board.id}/cards/{card.id}/comments",
        json={"body": "   "},
        headers=_auth_headers(author),
    )

    assert response.status_code == 400


def test_add_comment_rejects_missing_authorization_header(app, session):
    author = _make_user(session)
    board = _make_board_with_membership(session, author)
    card = _make_card(session, board, author)
    client = app.test_client()

    response = client.post(
        f"/api/boards/{board.id}/cards/{card.id}/comments",
        json={"body": "No token"},
    )

    assert response.status_code == 401


def test_add_comment_rejects_viewer_role(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    card = _make_card(session, board, owner)
    viewer = _make_user(session)
    session.add(BoardMembership(board_id=board.id, user_id=viewer.id, role="viewer"))
    session.flush()
    client = app.test_client()

    response = client.post(
        f"/api/boards/{board.id}/cards/{card.id}/comments",
        json={"body": "Viewers cannot comment"},
        headers=_auth_headers(viewer),
    )

    assert response.status_code == 403


def test_add_comment_rejects_non_board_member(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    card = _make_card(session, board, owner)
    outsider = _make_user(session)
    client = app.test_client()

    response = client.post(
        f"/api/boards/{board.id}/cards/{card.id}/comments",
        json={"body": "Not a member"},
        headers=_auth_headers(outsider),
    )

    assert response.status_code == 403
