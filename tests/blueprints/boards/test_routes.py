"""Integration tests for `app/blueprints/boards/routes.py` (Board_Service).

Exercises the five `boards` routes end-to-end through `app.test_client()`,
complementing the service-level tests in `test_service.py`. See tasks.md
Task 8.3 and requirements.md Requirement 3 (Board Management).
"""

import pytest

from app.extensions import generate_token
from app.models.board_membership import BoardMembership
from app.models.user import User

_COUNTER = {"n": 0}


def _make_user(session, name="Test User"):
    _COUNTER["n"] += 1
    user = User(
        email=f"route-user{_COUNTER['n']}@example.com",
        password_hash="hashed",
        name=name,
    )
    session.add(user)
    session.flush()
    return user


def _auth_headers(user):
    return {"Authorization": f"Bearer {generate_token(user.id)}"}


def test_create_board_returns_201_with_owner_membership(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.post(
        "/api/boards", json={"name": "My Board"}, headers=_auth_headers(user)
    )

    assert response.status_code == 201
    body = response.get_json()["data"]
    assert body["name"] == "My Board"

    membership = BoardMembership.query.filter_by(
        board_id=body["id"], user_id=user.id
    ).first()
    assert membership is not None
    assert membership.role == "owner"


def test_list_boards_returns_created_board(app, session):
    user = _make_user(session)
    client = app.test_client()
    create_response = client.post(
        "/api/boards", json={"name": "Listed Board"}, headers=_auth_headers(user)
    )
    board_id = create_response.get_json()["data"]["id"]

    response = client.get("/api/boards", headers=_auth_headers(user))

    assert response.status_code == 200
    ids = [board["id"] for board in response.get_json()["data"]]
    assert board_id in ids


def test_get_board_returns_detail_with_empty_columns(app, session):
    user = _make_user(session)
    client = app.test_client()
    create_response = client.post(
        "/api/boards", json={"name": "Detail Board"}, headers=_auth_headers(user)
    )
    board_id = create_response.get_json()["data"]["id"]

    response = client.get(f"/api/boards/{board_id}", headers=_auth_headers(user))

    assert response.status_code == 200
    body = response.get_json()["data"]
    assert body["id"] == board_id
    assert body["columns"] == []


def test_get_board_returns_nested_version_staleness_label_and_comment_fields(
    app, session
):
    """`board-detail-nested-fields` bugfix, end-to-end through the real
    `columns`/`cards`/`labels`/`comments` endpoints (tasks.md Task 4), plus
    `due_date` (Requirement 3.10, tasks.md Task 28).
    """
    user = _make_user(session)
    client = app.test_client()
    headers = _auth_headers(user)

    board_id = client.post(
        "/api/boards", json={"name": "Enriched Board"}, headers=headers
    ).get_json()["data"]["id"]
    column_id = client.post(
        f"/api/boards/{board_id}/columns", json={"name": "To Do"}, headers=headers
    ).get_json()["data"]["id"]
    card = client.post(
        f"/api/boards/{board_id}/columns/{column_id}/cards",
        json={"title": "A card", "due_date": "2026-12-01"},
        headers=headers,
    ).get_json()["data"]
    card_id = card["id"]

    label_id = client.post(
        f"/api/boards/{board_id}/labels",
        json={"name": "Bug", "color": "red"},
        headers=headers,
    ).get_json()["data"]["id"]
    client.post(
        f"/api/boards/{board_id}/cards/{card_id}/labels",
        json={"label_id": label_id},
        headers=headers,
    )
    client.post(
        f"/api/boards/{board_id}/cards/{card_id}/comments",
        json={"body": "A comment"},
        headers=headers,
    )

    response = client.get(f"/api/boards/{board_id}", headers=headers)

    assert response.status_code == 200
    dumped_column = response.get_json()["data"]["columns"][0]
    assert dumped_column["version"] == 0

    dumped_card = dumped_column["cards"][0]
    assert dumped_card["version"] == card["version"]
    assert dumped_card["is_stale"] is False
    assert dumped_card["label_ids"] == [label_id]
    assert dumped_card["comment_count"] == 1
    assert dumped_card["due_date"] == "2026-12-01"


def test_update_board_renames_it(app, session):
    user = _make_user(session)
    client = app.test_client()
    create_response = client.post(
        "/api/boards", json={"name": "Old Name"}, headers=_auth_headers(user)
    )
    board_id = create_response.get_json()["data"]["id"]

    response = client.patch(
        f"/api/boards/{board_id}",
        json={"name": "New Name"},
        headers=_auth_headers(user),
    )

    assert response.status_code == 200
    assert response.get_json()["data"]["name"] == "New Name"


def test_delete_board_then_get_returns_404(app, session):
    user = _make_user(session)
    client = app.test_client()
    create_response = client.post(
        "/api/boards", json={"name": "Doomed Board"}, headers=_auth_headers(user)
    )
    board_id = create_response.get_json()["data"]["id"]

    delete_response = client.delete(
        f"/api/boards/{board_id}", headers=_auth_headers(user)
    )
    assert delete_response.status_code == 204
    assert delete_response.get_data() == b""

    get_response = client.get(f"/api/boards/{board_id}", headers=_auth_headers(user))
    assert get_response.status_code == 404


@pytest.mark.parametrize(
    "method,path_suffix",
    [
        ("post", ""),
        ("get", ""),
        ("get", "/00000000-0000-0000-0000-000000000000"),
        ("patch", "/00000000-0000-0000-0000-000000000000"),
        ("delete", "/00000000-0000-0000-0000-000000000000"),
    ],
)
def test_routes_reject_missing_authorization_header(app, session, method, path_suffix):
    client = app.test_client()

    response = getattr(client, method)(f"/api/boards{path_suffix}")

    assert response.status_code == 401
