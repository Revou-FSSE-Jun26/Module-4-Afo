"""Integration tests for `app/blueprints/cards/routes.py`'s `my_cards_bp`
(`GET /api/cards/mine`, My Tasks Listing).

Exercises the cross-Board "my assigned Cards" endpoint end-to-end through
`app.test_client()`. See tasks.md Task 36 and requirements.md
Requirement 22 (My Tasks Listing). The rest of the `cards` blueprint
(`cards_bp`'s own CRUD/move routes) has no dedicated route tests of its
own yet (out of scope for this addition).
"""

from app.extensions import generate_token
from app.models.user import User

_COUNTER = {"n": 0}


def _make_user(session, name="Test User"):
    _COUNTER["n"] += 1
    user = User(
        email=f"my-tasks-user{_COUNTER['n']}@example.com",
        password_hash="hashed",
        name=name,
    )
    session.add(user)
    session.flush()
    return user


def _auth_headers(user):
    return {"Authorization": f"Bearer {generate_token(user.id)}"}


def _create_assigned_card(client, headers, assignee_id, board_name, title, due_date=None):
    """Creates a Board/Column/Card and assigns `assignee_id` to it,
    returning `(board_id, board_name, card_id)`.
    """
    board_id = client.post(
        "/api/boards", json={"name": board_name}, headers=headers
    ).get_json()["data"]["id"]
    column_id = client.post(
        f"/api/boards/{board_id}/columns", json={"name": "To Do"}, headers=headers
    ).get_json()["data"]["id"]
    card_body = {"title": title}
    if due_date is not None:
        card_body["due_date"] = due_date
    card_id = client.post(
        f"/api/boards/{board_id}/columns/{column_id}/cards",
        json=card_body,
        headers=headers,
    ).get_json()["data"]["id"]
    client.patch(
        f"/api/boards/{board_id}/columns/{column_id}/cards/{card_id}",
        json={"assignee_id": str(assignee_id)},
        headers=headers,
    )
    return board_id, card_id


def test_list_my_cards_returns_cards_assigned_across_two_boards(app, session):
    user = _make_user(session)
    client = app.test_client()
    headers = _auth_headers(user)

    board_1_id, card_1_id = _create_assigned_card(
        client, headers, user.id, "Board One", "Card on board one"
    )
    board_2_id, card_2_id = _create_assigned_card(
        client, headers, user.id, "Board Two", "Card on board two"
    )

    response = client.get("/api/cards/mine", headers=headers)

    assert response.status_code == 200
    items = response.get_json()["data"]
    returned_board_ids = {item["board_id"] for item in items}
    returned_card_ids = {item["id"] for item in items}
    assert returned_board_ids == {board_1_id, board_2_id}
    assert returned_card_ids == {card_1_id, card_2_id}
    by_card_id = {item["id"]: item for item in items}
    assert by_card_id[card_1_id]["board_name"] == "Board One"
    assert by_card_id[card_2_id]["board_name"] == "Board Two"


def test_list_my_cards_orders_by_due_date_ascending_with_nulls_last(app, session):
    user = _make_user(session)
    client = app.test_client()
    headers = _auth_headers(user)

    _, no_due_date_card = _create_assigned_card(
        client, headers, user.id, "Board", "No due date"
    )
    _, later_card = _create_assigned_card(
        client, headers, user.id, "Board", "Later", due_date="2026-12-31"
    )
    _, earlier_card = _create_assigned_card(
        client, headers, user.id, "Board", "Earlier", due_date="2026-12-01"
    )

    response = client.get("/api/cards/mine", headers=headers)

    assert response.status_code == 200
    ordered_ids = [item["id"] for item in response.get_json()["data"]]
    assert ordered_ids == [earlier_card, later_card, no_due_date_card]


def test_list_my_cards_excludes_cards_assigned_to_other_users(app, session):
    user = _make_user(session)
    other_user = _make_user(session)
    client = app.test_client()
    headers = _auth_headers(user)

    board_id = client.post(
        "/api/boards", json={"name": "Shared Board"}, headers=headers
    ).get_json()["data"]["id"]
    column_id = client.post(
        f"/api/boards/{board_id}/columns", json={"name": "To Do"}, headers=headers
    ).get_json()["data"]["id"]
    card_id = client.post(
        f"/api/boards/{board_id}/columns/{column_id}/cards",
        json={"title": "Not mine"},
        headers=headers,
    ).get_json()["data"]["id"]
    # `other_user` must hold a BoardMembership before they can be assigned
    # (R16.4) — invited as a `member` by the board's owner.
    client.post(
        f"/api/boards/{board_id}/members",
        json={"email": other_user.email, "role": "member"},
        headers=headers,
    )
    client.patch(
        f"/api/boards/{board_id}/columns/{column_id}/cards/{card_id}",
        json={"assignee_id": str(other_user.id)},
        headers=headers,
    )

    response = client.get("/api/cards/mine", headers=headers)

    assert response.status_code == 200
    assert response.get_json()["data"] == []

    other_response = client.get("/api/cards/mine", headers=_auth_headers(other_user))
    assert [item["id"] for item in other_response.get_json()["data"]] == [card_id]


def test_list_my_cards_returns_empty_list_when_no_assignments(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.get("/api/cards/mine", headers=_auth_headers(user))

    assert response.status_code == 200
    assert response.get_json()["data"] == []


def test_list_my_cards_without_token_returns_401(app, session):
    client = app.test_client()

    response = client.get("/api/cards/mine")

    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "AUTHENTICATION_REQUIRED"
