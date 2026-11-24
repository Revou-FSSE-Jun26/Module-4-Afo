"""Integration tests for `app/blueprints/users/routes.py` (Auth_Service).

Exercises `PATCH /api/auth/password` end-to-end through `app.test_client()`.
See tasks.md's password-change task and requirements.md Requirement 15
(Password Change). `register`/`login` have no dedicated route tests of
their own yet (out of scope for this addition).
"""

from app.extensions import generate_token
from app.models.user import User
from werkzeug.security import generate_password_hash

_COUNTER = {"n": 0}

_ORIGINAL_PASSWORD = "original-password-123"


def _make_user(session, password=_ORIGINAL_PASSWORD):
    _COUNTER["n"] += 1
    user = User(
        email=f"password-user{_COUNTER['n']}@example.com",
        password_hash=generate_password_hash(password),
        name="Test User",
    )
    session.add(user)
    session.flush()
    return user


def _auth_headers(user):
    return {"Authorization": f"Bearer {generate_token(user.id)}"}


def test_change_password_success_updates_hash_and_returns_user(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.patch(
        "/api/auth/password",
        json={"current_password": _ORIGINAL_PASSWORD, "new_password": "brand-new-password-456"},
        headers=_auth_headers(user),
    )

    assert response.status_code == 200
    body = response.get_json()["data"]
    assert body["id"] == str(user.id)
    assert "password" not in body
    assert "password_hash" not in body

    login_old = client.post(
        "/api/auth/login",
        json={"email": user.email, "password": _ORIGINAL_PASSWORD},
    )
    assert login_old.status_code == 401

    login_new = client.post(
        "/api/auth/login",
        json={"email": user.email, "password": "brand-new-password-456"},
    )
    assert login_new.status_code == 200


def test_change_password_wrong_current_password_returns_401_and_leaves_hash_unchanged(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.patch(
        "/api/auth/password",
        json={"current_password": "not-the-real-password", "new_password": "brand-new-password-456"},
        headers=_auth_headers(user),
    )

    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "AUTHENTICATION_FAILED"

    login_old = client.post(
        "/api/auth/login",
        json={"email": user.email, "password": _ORIGINAL_PASSWORD},
    )
    assert login_old.status_code == 200


def test_change_password_missing_fields_returns_validation_error(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.patch(
        "/api/auth/password",
        json={},
        headers=_auth_headers(user),
    )

    assert response.status_code == 400
    error = response.get_json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert "current_password" in error["fields"]
    assert "new_password" in error["fields"]


def test_change_password_new_password_too_short_returns_validation_error(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.patch(
        "/api/auth/password",
        json={"current_password": _ORIGINAL_PASSWORD, "new_password": "short"},
        headers=_auth_headers(user),
    )

    assert response.status_code == 400
    assert "new_password" in response.get_json()["error"]["fields"]


def test_change_password_without_token_returns_401(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.patch(
        "/api/auth/password",
        json={"current_password": _ORIGINAL_PASSWORD, "new_password": "brand-new-password-456"},
    )

    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "AUTHENTICATION_REQUIRED"
