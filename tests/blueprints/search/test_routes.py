"""Integration tests for `app/blueprints/search/routes.py` (Search_Service).

Exercises `GET /api/search` end-to-end through `app.test_client()`. See
tasks.md Task 26 and requirements.md Requirement 18 (Global Search).
"""

from app.extensions import generate_token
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
        email=f"search-route-user{_COUNTER['n']}@example.com",
        password_hash="hashed",
        name=name,
    )
    session.add(user)
    session.flush()
    return user


def _make_board(session, owner, name="Project Phoenix", role="owner"):
    board = Board(name=name, created_by=owner.id)
    session.add(board)
    session.flush()
    session.add(BoardMembership(board_id=board.id, user_id=owner.id, role=role))
    session.flush()
    return board


def _make_column(session, board, user, name="To Do"):
    column = BoardColumn(board_id=board.id, name=name, position=0, created_by=user.id)
    session.add(column)
    session.flush()
    return column


def _make_card(session, column, user, title="Fix the phoenix login bug", description=None):
    card = Card(
        column_id=column.id,
        title=title,
        description=description,
        position=0,
        created_by=user.id,
    )
    session.add(card)
    session.flush()
    return card


def _auth_headers(user):
    return {"Authorization": f"Bearer {generate_token(user.id)}"}


def test_search_returns_matches_with_location_context(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner, name="Project Phoenix")
    column = _make_column(session, board, owner, name="Phoenix Backlog")
    card = _make_card(session, column, owner, title="Fix the phoenix login bug")
    comment = Comment(card_id=card.id, author_id=owner.id, body="The phoenix bug is back again")
    session.add(comment)
    session.flush()

    client = app.test_client()
    response = client.get("/api/search?q=phoenix", headers=_auth_headers(owner))

    assert response.status_code == 200
    data = response.get_json()["data"]

    assert [b["name"] for b in data["boards"]] == ["Project Phoenix"]

    assert len(data["columns"]) == 1
    assert data["columns"][0]["name"] == "Phoenix Backlog"
    assert data["columns"][0]["board_id"] == str(board.id)
    assert data["columns"][0]["board_name"] == "Project Phoenix"

    assert len(data["cards"]) == 1
    assert data["cards"][0]["title"] == "Fix the phoenix login bug"
    assert data["cards"][0]["column_id"] == str(column.id)
    assert data["cards"][0]["column_name"] == "Phoenix Backlog"
    assert data["cards"][0]["board_name"] == "Project Phoenix"

    assert len(data["comments"]) == 1
    assert "phoenix" in data["comments"][0]["snippet"].lower()
    assert data["comments"][0]["card_id"] == str(card.id)
    assert data["comments"][0]["card_title"] == "Fix the phoenix login bug"
    assert data["comments"][0]["column_name"] == "Phoenix Backlog"
    assert data["comments"][0]["board_name"] == "Project Phoenix"


def test_search_is_case_insensitive(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner, name="Project Phoenix")

    client = app.test_client()
    response = client.get("/api/search?q=PHOENIX", headers=_auth_headers(owner))

    assert response.status_code == 200
    assert [b["name"] for b in response.get_json()["data"]["boards"]] == ["Project Phoenix"]


def test_search_excludes_boards_the_user_is_not_a_member_of(app, session):
    owner = _make_user(session, name="Owner")
    outsider = _make_user(session, name="Outsider")
    _make_board(session, owner, name="Secret Phoenix Project")

    client = app.test_client()
    response = client.get("/api/search?q=phoenix", headers=_auth_headers(outsider))

    assert response.status_code == 200
    data = response.get_json()["data"]
    assert data["boards"] == []
    assert data["columns"] == []
    assert data["cards"] == []
    assert data["comments"] == []


def test_search_card_matches_only_title_not_description(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner)
    column = _make_column(session, board, owner)
    _make_card(
        session,
        column,
        owner,
        title="Unrelated title",
        description="mentions phoenix only in the description",
    )

    client = app.test_client()
    response = client.get("/api/search?q=phoenix", headers=_auth_headers(owner))

    assert response.status_code == 200
    assert response.get_json()["data"]["cards"] == []


def test_search_rejects_missing_query(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.get("/api/search", headers=_auth_headers(user))

    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "VALIDATION_ERROR"


def test_search_rejects_whitespace_only_query(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.get("/api/search?q=%20%20", headers=_auth_headers(user))

    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "VALIDATION_ERROR"


def test_search_rejects_over_length_query(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.get(f"/api/search?q={'a' * 101}", headers=_auth_headers(user))

    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "VALIDATION_ERROR"


def test_search_requires_authentication(app, session):
    client = app.test_client()

    response = client.get("/api/search?q=phoenix")

    assert response.status_code == 401
