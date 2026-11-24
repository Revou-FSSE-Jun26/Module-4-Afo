"""Integration tests for `app/blueprints/memberships/routes.py` (Membership_Service).

Exercises the four `memberships` routes end-to-end through
`app.test_client()`, complementing the service-level tests in
`test_service.py`. See tasks.md Task 9.3 and requirements.md Requirement 4
(Board Membership Management).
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
        email=f"member-route-user{_COUNTER['n']}@example.com",
        password_hash="hashed",
        name=name,
    )
    session.add(user)
    session.flush()
    return user


def _make_board_with_owner(session, owner):
    board = Board(name="Membership Routes Board", created_by=owner.id)
    session.add(board)
    session.flush()
    session.add(BoardMembership(board_id=board.id, user_id=owner.id, role="owner"))
    session.flush()
    return board


def _auth_headers(user):
    return {"Authorization": f"Bearer {generate_token(user.id)}"}


def test_invite_member_returns_201_with_membership(app, session):
    owner = _make_user(session, name="Owner")
    invitee = _make_user(session, name="Invitee")
    board = _make_board_with_owner(session, owner)
    client = app.test_client()

    response = client.post(
        f"/api/boards/{board.id}/members",
        json={"email": invitee.email, "role": "member"},
        headers=_auth_headers(owner),
    )

    assert response.status_code == 201
    body = response.get_json()["data"]
    assert body["user_id"] == str(invitee.id)
    assert body["role"] == "member"


def test_list_members_contains_invited_member(app, session):
    owner = _make_user(session, name="Owner")
    invitee = _make_user(session, name="Invitee")
    board = _make_board_with_owner(session, owner)
    client = app.test_client()
    client.post(
        f"/api/boards/{board.id}/members",
        json={"email": invitee.email, "role": "member"},
        headers=_auth_headers(owner),
    )

    response = client.get(
        f"/api/boards/{board.id}/members", headers=_auth_headers(owner)
    )

    assert response.status_code == 200
    user_ids = [member["user_id"] for member in response.get_json()["data"]]
    assert str(invitee.id) in user_ids


def test_change_role_updates_member(app, session):
    owner = _make_user(session, name="Owner")
    invitee = _make_user(session, name="Invitee")
    board = _make_board_with_owner(session, owner)
    client = app.test_client()
    client.post(
        f"/api/boards/{board.id}/members",
        json={"email": invitee.email, "role": "member"},
        headers=_auth_headers(owner),
    )

    response = client.patch(
        f"/api/boards/{board.id}/members/{invitee.id}",
        json={"role": "viewer"},
        headers=_auth_headers(owner),
    )

    assert response.status_code == 200
    assert response.get_json()["data"]["role"] == "viewer"


def test_remove_member_then_list_no_longer_contains_it(app, session):
    owner = _make_user(session, name="Owner")
    invitee = _make_user(session, name="Invitee")
    board = _make_board_with_owner(session, owner)
    client = app.test_client()
    client.post(
        f"/api/boards/{board.id}/members",
        json={"email": invitee.email, "role": "member"},
        headers=_auth_headers(owner),
    )

    delete_response = client.delete(
        f"/api/boards/{board.id}/members/{invitee.id}", headers=_auth_headers(owner)
    )
    assert delete_response.status_code == 204
    assert delete_response.get_data() == b""

    list_response = client.get(
        f"/api/boards/{board.id}/members", headers=_auth_headers(owner)
    )
    user_ids = [member["user_id"] for member in list_response.get_json()["data"]]
    assert str(invitee.id) not in user_ids


@pytest.mark.parametrize(
    "method,path_suffix,json_body",
    [
        ("post", "/members", {"email": "x@example.com", "role": "member"}),
        ("get", "/members", None),
        ("patch", "/members/00000000-0000-0000-0000-000000000000", {"role": "viewer"}),
        ("delete", "/members/00000000-0000-0000-0000-000000000000", None),
    ],
)
def test_routes_reject_non_owner(app, session, method, path_suffix, json_body):
    # An outsider (no BoardMembership at all) is rejected with 403 on every
    # route, including `GET /members` (min. role `viewer`): a `member`/
    # `viewer` role would pass that route's own authorization check, so
    # only a non-member demonstrates rejection uniformly across all four.
    owner = _make_user(session, name="Owner")
    non_owner = _make_user(session, name="Non Owner")
    board = _make_board_with_owner(session, owner)
    client = app.test_client()

    kwargs = {"headers": _auth_headers(non_owner)}
    if json_body is not None:
        kwargs["json"] = json_body

    response = getattr(client, method)(
        f"/api/boards/{board.id}{path_suffix}", **kwargs
    )

    assert response.status_code == 403


@pytest.mark.parametrize(
    "method,path_suffix,json_body",
    [
        ("post", "/members", {"email": "x@example.com", "role": "member"}),
        ("get", "/members", None),
        ("patch", "/members/00000000-0000-0000-0000-000000000000", {"role": "viewer"}),
        ("delete", "/members/00000000-0000-0000-0000-000000000000", None),
    ],
)
def test_routes_reject_missing_authorization_header(
    app, session, method, path_suffix, json_body
):
    owner = _make_user(session, name="Owner")
    board = _make_board_with_owner(session, owner)
    client = app.test_client()

    kwargs = {}
    if json_body is not None:
        kwargs["json"] = json_body

    response = getattr(client, method)(
        f"/api/boards/{board.id}{path_suffix}", **kwargs
    )

    assert response.status_code == 401
