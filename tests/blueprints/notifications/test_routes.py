"""Integration tests for `app/blueprints/notifications/routes.py`
(Notification_Service).

Exercises `GET /api/notifications`'s pagination end-to-end through
`app.test_client()`. See tasks.md Task 34 and requirements.md
Requirement 17.12/17.13 (Notification List Pagination). Notifications are
inserted directly via the `session` fixture rather than through the
event-driven triggers (comment/assignment/invite) that normally create
them, since this file is only exercising the list endpoint's own
pagination behavior, not Notification generation itself.
"""

from app.extensions import generate_token
from app.models.board import Board
from app.models.notification import Notification
from app.models.user import User

_COUNTER = {"n": 0}


def _make_user(session, name="Test User"):
    _COUNTER["n"] += 1
    user = User(
        email=f"notif-user{_COUNTER['n']}@example.com",
        password_hash="hashed",
        name=name,
    )
    session.add(user)
    session.flush()
    return user


def _make_board(session, user):
    board = Board(name="Notif Board", created_by=user.id)
    session.add(board)
    session.flush()
    return board


def _make_notification(session, user, board, message="A notification"):
    notification = Notification(
        user_id=user.id,
        type="board_invite",
        message=message,
        board_id=board.id,
    )
    session.add(notification)
    session.flush()
    return notification


def _auth_headers(user):
    return {"Authorization": f"Bearer {generate_token(user.id)}"}


def test_list_notifications_defaults_to_page_1_per_page_20(app, session):
    user = _make_user(session)
    board = _make_board(session, user)
    for i in range(3):
        _make_notification(session, user, board, message=f"Notification {i}")
    client = app.test_client()

    response = client.get("/api/notifications", headers=_auth_headers(user))

    assert response.status_code == 200
    body = response.get_json()["data"]
    assert len(body["items"]) == 3
    assert body["pagination"] == {
        "page": 1,
        "per_page": 20,
        "total": 3,
        "total_pages": 1,
    }


def test_list_notifications_second_page_returns_remaining_items(app, session):
    user = _make_user(session)
    board = _make_board(session, user)
    for i in range(25):
        _make_notification(session, user, board, message=f"Notification {i}")
    client = app.test_client()

    response = client.get(
        "/api/notifications?page=2&per_page=20", headers=_auth_headers(user)
    )

    assert response.status_code == 200
    body = response.get_json()["data"]
    assert len(body["items"]) == 5
    assert body["pagination"] == {
        "page": 2,
        "per_page": 20,
        "total": 25,
        "total_pages": 2,
    }


def test_list_notifications_empty_returns_zero_total_pages(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.get("/api/notifications", headers=_auth_headers(user))

    assert response.status_code == 200
    body = response.get_json()["data"]
    assert body["items"] == []
    assert body["pagination"]["total"] == 0
    assert body["pagination"]["total_pages"] == 0


def test_list_notifications_page_zero_returns_validation_error(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.get("/api/notifications?page=0", headers=_auth_headers(user))

    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "VALIDATION_ERROR"


def test_list_notifications_non_integer_per_page_returns_validation_error(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.get(
        "/api/notifications?per_page=abc", headers=_auth_headers(user)
    )

    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "VALIDATION_ERROR"


def test_list_notifications_per_page_over_100_returns_validation_error(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.get(
        "/api/notifications?per_page=101", headers=_auth_headers(user)
    )

    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "VALIDATION_ERROR"


def test_list_notifications_only_returns_own_notifications(app, session):
    user = _make_user(session)
    other_user = _make_user(session)
    board = _make_board(session, user)
    _make_notification(session, other_user, board, message="Not yours")
    client = app.test_client()

    response = client.get("/api/notifications", headers=_auth_headers(user))

    assert response.status_code == 200
    assert response.get_json()["data"]["items"] == []


def test_list_notifications_without_token_returns_401(app, session):
    client = app.test_client()

    response = client.get("/api/notifications")

    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "AUTHENTICATION_REQUIRED"
