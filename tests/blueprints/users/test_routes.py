"""Integration tests for `app/blueprints/users/routes.py` (Auth_Service).

Exercises `PATCH /api/users/password` and `GET`/`PATCH /api/users/me`
end-to-end through `app.test_client()`. See tasks.md's password-change
and User Profile (Task 32) tasks, and requirements.md Requirement 15
(Password Change) and Requirement 21 (User Profile Management).
`register`/`login` now live in `app/blueprints/auth/routes.py` (Task 38)
and still have no dedicated route tests of their own (out of scope for
this addition) — they're only exercised indirectly below, via
`/api/auth/login` calls that verify a password change took effect.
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
        "/api/users/password",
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
        "/api/users/password",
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
        "/api/users/password",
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
        "/api/users/password",
        json={"current_password": _ORIGINAL_PASSWORD, "new_password": "short"},
        headers=_auth_headers(user),
    )

    assert response.status_code == 400
    assert "new_password" in response.get_json()["error"]["fields"]


def test_change_password_without_token_returns_401(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.patch(
        "/api/users/password",
        json={"current_password": _ORIGINAL_PASSWORD, "new_password": "brand-new-password-456"},
    )

    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "AUTHENTICATION_REQUIRED"


def test_get_profile_returns_own_profile_without_password(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.get("/api/users/me", headers=_auth_headers(user))

    assert response.status_code == 200
    body = response.get_json()["data"]
    assert body["id"] == str(user.id)
    assert body["email"] == user.email
    assert body["name"] == user.name
    assert "password" not in body
    assert "password_hash" not in body


def test_get_profile_without_token_returns_401(app, session):
    client = app.test_client()

    response = client.get("/api/users/me")

    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "AUTHENTICATION_REQUIRED"


def test_update_profile_success_updates_name_and_email(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.patch(
        "/api/users/me",
        json={"name": "New Name", "email": "new-email@example.com"},
        headers=_auth_headers(user),
    )

    assert response.status_code == 200
    body = response.get_json()["data"]
    assert body["name"] == "New Name"
    assert body["email"] == "new-email@example.com"

    get_response = client.get("/api/users/me", headers=_auth_headers(user))
    assert get_response.get_json()["data"]["name"] == "New Name"
    assert get_response.get_json()["data"]["email"] == "new-email@example.com"


def test_update_profile_resubmitting_own_current_email_succeeds(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.patch(
        "/api/users/me",
        json={"name": "Renamed Only", "email": user.email},
        headers=_auth_headers(user),
    )

    assert response.status_code == 200
    body = response.get_json()["data"]
    assert body["name"] == "Renamed Only"
    assert body["email"] == user.email


def test_update_profile_duplicate_email_returns_409_and_leaves_row_unchanged(app, session):
    first_user = _make_user(session)
    second_user = _make_user(session)
    client = app.test_client()

    response = client.patch(
        "/api/users/me",
        json={"name": "Taken Email Attempt", "email": first_user.email},
        headers=_auth_headers(second_user),
    )

    assert response.status_code == 409
    assert response.get_json()["error"]["code"] == "CONFLICT"

    get_response = client.get("/api/users/me", headers=_auth_headers(second_user))
    body = get_response.get_json()["data"]
    assert body["name"] != "Taken Email Attempt"
    assert body["email"] == second_user.email


def test_update_profile_missing_fields_returns_validation_error(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.patch("/api/users/me", json={}, headers=_auth_headers(user))

    assert response.status_code == 400
    error = response.get_json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert "name" in error["fields"]
    assert "email" in error["fields"]


def test_update_profile_invalid_email_returns_validation_error(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.patch(
        "/api/users/me",
        json={"name": "Still Valid Name", "email": "not-an-email"},
        headers=_auth_headers(user),
    )

    assert response.status_code == 400
    assert "email" in response.get_json()["error"]["fields"]


def test_update_profile_without_token_returns_401(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.patch(
        "/api/users/me",
        json={"name": "No Token", "email": "no-token@example.com"},
    )

    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "AUTHENTICATION_REQUIRED"
