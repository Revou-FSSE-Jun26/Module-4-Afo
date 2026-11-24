"""Integration tests for the `labels` blueprint's list and update routes
(`GET /api/boards/<board_id>/labels`, `PATCH .../labels/<label_id>`).

Exercises them end-to-end through `app.test_client()`. See tasks.md and
requirements.md Requirement 9 (Label Management and Assignment, R9.10-R9.12).
"""

from app.extensions import generate_token
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.label import Label
from app.models.user import User

_COUNTER = {"n": 0}


def _make_user(session, name="Test User"):
    _COUNTER["n"] += 1
    user = User(
        email=f"label-route-user{_COUNTER['n']}@example.com",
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


def _auth_headers(user):
    return {"Authorization": f"Bearer {generate_token(user.id)}"}


def test_list_labels_returns_every_board_label(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    session.add(Label(board_id=board.id, name="Urgent", color="red"))
    session.add(Label(board_id=board.id, name="Backlog", color="gray"))
    session.flush()
    client = app.test_client()

    response = client.get(f"/api/boards/{board.id}/labels", headers=_auth_headers(owner))

    assert response.status_code == 200
    names = {label["name"] for label in response.get_json()["data"]}
    assert names == {"Urgent", "Backlog"}


def test_list_labels_returns_empty_list_when_board_has_none(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    client = app.test_client()

    response = client.get(f"/api/boards/{board.id}/labels", headers=_auth_headers(owner))

    assert response.status_code == 200
    assert response.get_json()["data"] == []


def test_list_labels_viewer_can_read(app, session):
    owner = _make_user(session, name="Owner")
    viewer = _make_user(session, name="Viewer")
    board = _make_board_with_membership(session, owner)
    session.add(BoardMembership(board_id=board.id, user_id=viewer.id, role="viewer"))
    session.flush()
    client = app.test_client()

    response = client.get(f"/api/boards/{board.id}/labels", headers=_auth_headers(viewer))

    assert response.status_code == 200


def test_list_labels_rejects_non_member(app, session):
    owner = _make_user(session, name="Owner")
    outsider = _make_user(session, name="Outsider")
    board = _make_board_with_membership(session, owner)
    client = app.test_client()

    response = client.get(f"/api/boards/{board.id}/labels", headers=_auth_headers(outsider))

    assert response.status_code == 403


def test_update_label_renames_and_recolors(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    label = Label(board_id=board.id, name="Old name", color="gray")
    session.add(label)
    session.flush()
    client = app.test_client()

    response = client.patch(
        f"/api/boards/{board.id}/labels/{label.id}",
        json={"name": "New name", "color": "blue"},
        headers=_auth_headers(owner),
    )

    assert response.status_code == 200
    body = response.get_json()["data"]
    assert body["name"] == "New name"
    assert body["color"] == "blue"


def test_update_label_rejects_invalid_color(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    label = Label(board_id=board.id, name="Old name", color="gray")
    session.add(label)
    session.flush()
    client = app.test_client()

    response = client.patch(
        f"/api/boards/{board.id}/labels/{label.id}",
        json={"name": "New name", "color": "not-a-color"},
        headers=_auth_headers(owner),
    )

    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "VALIDATION_ERROR"


def test_update_label_rejects_viewer(app, session):
    owner = _make_user(session, name="Owner")
    viewer = _make_user(session, name="Viewer")
    board = _make_board_with_membership(session, owner)
    session.add(BoardMembership(board_id=board.id, user_id=viewer.id, role="viewer"))
    label = Label(board_id=board.id, name="Old name", color="gray")
    session.add(label)
    session.flush()
    client = app.test_client()

    response = client.patch(
        f"/api/boards/{board.id}/labels/{label.id}",
        json={"name": "New name", "color": "blue"},
        headers=_auth_headers(viewer),
    )

    assert response.status_code == 403


def test_update_label_not_found_for_mismatched_board(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    other_board = _make_board_with_membership(session, owner)
    label = Label(board_id=other_board.id, name="Elsewhere", color="gray")
    session.add(label)
    session.flush()
    client = app.test_client()

    response = client.patch(
        f"/api/boards/{board.id}/labels/{label.id}",
        json={"name": "New name", "color": "blue"},
        headers=_auth_headers(owner),
    )

    assert response.status_code == 404
    assert response.get_json()["error"]["code"] == "LABEL_NOT_FOUND"
