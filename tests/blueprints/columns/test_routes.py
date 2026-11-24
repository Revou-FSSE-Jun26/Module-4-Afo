"""Integration tests for `app/blueprints/columns/routes.py` (Column_Service).

Exercises the four `columns` routes end-to-end through `app.test_client()`,
complementing the service-level tests in `test_service.py`. See tasks.md
Task 11.4 and requirements.md Requirement 5 (Column Management) and
Requirement 6 (Column Reordering).
"""

import pytest

from app.extensions import generate_token
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.user import User

_COUNTER = {"n": 0}


def _make_user(session, name="Test User"):
    _COUNTER["n"] += 1
    user = User(
        email=f"column-route-user{_COUNTER['n']}@example.com",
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


def test_create_column_returns_201(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    client = app.test_client()

    response = client.post(
        f"/api/boards/{board.id}/columns",
        json={"name": "To Do"},
        headers=_auth_headers(owner),
    )

    assert response.status_code == 201
    body = response.get_json()["data"]
    assert body["name"] == "To Do"
    assert body["board_id"] == str(board.id)


def test_rename_column_returns_200(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    client = app.test_client()
    create_response = client.post(
        f"/api/boards/{board.id}/columns",
        json={"name": "Old Name"},
        headers=_auth_headers(owner),
    )
    column_id = create_response.get_json()["data"]["id"]

    response = client.patch(
        f"/api/boards/{board.id}/columns/{column_id}",
        json={"name": "New Name"},
        headers=_auth_headers(owner),
    )

    assert response.status_code == 200
    assert response.get_json()["data"]["name"] == "New Name"


def test_reorder_column_returns_200_and_updates_board_detail_order(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    client = app.test_client()
    headers = _auth_headers(owner)
    first = client.post(
        f"/api/boards/{board.id}/columns", json={"name": "A"}, headers=headers
    ).get_json()["data"]
    second = client.post(
        f"/api/boards/{board.id}/columns", json={"name": "B"}, headers=headers
    ).get_json()["data"]

    response = client.patch(
        f"/api/boards/{board.id}/columns/{second['id']}/position",
        json={"target_position": 0, "version": second["version"]},
        headers=headers,
    )

    assert response.status_code == 200
    assert response.get_json()["data"]["id"] == second["id"]

    detail_response = client.get(f"/api/boards/{board.id}", headers=headers)
    ordered_ids = [c["id"] for c in detail_response.get_json()["data"]["columns"]]
    assert ordered_ids == [second["id"], first["id"]]


def test_delete_column_then_board_detail_omits_it(app, session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    client = app.test_client()
    headers = _auth_headers(owner)
    create_response = client.post(
        f"/api/boards/{board.id}/columns", json={"name": "Doomed"}, headers=headers
    )
    column_id = create_response.get_json()["data"]["id"]

    delete_response = client.delete(
        f"/api/boards/{board.id}/columns/{column_id}", headers=headers
    )
    assert delete_response.status_code == 204
    assert delete_response.get_data() == b""

    detail_response = client.get(f"/api/boards/{board.id}", headers=headers)
    ids = [c["id"] for c in detail_response.get_json()["data"]["columns"]]
    assert column_id not in ids


@pytest.mark.parametrize(
    "method,path_suffix,json_body",
    [
        ("post", "/columns", {"name": "Nope"}),
        ("patch", "/columns/{column_id}", {"name": "Nope"}),
        ("delete", "/columns/{column_id}", None),
        (
            "patch",
            "/columns/{column_id}/position",
            {"target_position": 0, "version": 0},
        ),
    ],
)
def test_routes_reject_viewer(app, session, method, path_suffix, json_body):
    owner = _make_user(session)
    viewer = _make_user(session)
    board = _make_board_with_membership(session, owner)
    session.add(BoardMembership(board_id=board.id, user_id=viewer.id, role="viewer"))
    session.flush()
    client = app.test_client()
    create_response = client.post(
        f"/api/boards/{board.id}/columns",
        json={"name": "Existing"},
        headers=_auth_headers(owner),
    )
    column_id = create_response.get_json()["data"]["id"]
    path = f"/api/boards/{board.id}{path_suffix.format(column_id=column_id)}"

    kwargs = {"headers": _auth_headers(viewer)}
    if json_body is not None:
        kwargs["json"] = json_body
    response = getattr(client, method)(path, **kwargs)

    assert response.status_code == 403


@pytest.mark.parametrize(
    "method,path_suffix",
    [
        ("post", "/columns"),
        ("patch", "/columns/00000000-0000-0000-0000-000000000000"),
        ("delete", "/columns/00000000-0000-0000-0000-000000000000"),
        ("patch", "/columns/00000000-0000-0000-0000-000000000000/position"),
    ],
)
def test_routes_reject_missing_authorization_header(app, session, method, path_suffix):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    client = app.test_client()

    response = getattr(client, method)(f"/api/boards/{board.id}{path_suffix}")

    assert response.status_code == 401
