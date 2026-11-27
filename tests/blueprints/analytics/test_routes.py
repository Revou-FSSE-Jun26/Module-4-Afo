"""Integration tests for `app/blueprints/analytics/routes.py` (Analytics_Service).

Exercises `GET /api/boards/<board_id>/analytics` and the
`/api/boards/<board_id>/done-column` endpoints end-to-end through
`app.test_client()`. See tasks.md Task 30 and requirements.md
Requirement 20 (Board Analytics).
"""

from datetime import datetime, timedelta, timezone

from app.extensions import generate_token
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.card import Card
from app.models.column import BoardColumn
from app.models.comment import Comment
from app.models.user import User

_COUNTER = {"n": 0}

_WITHIN_THIS_WEEK = timedelta(hours=10)
_OUTSIDE_THIS_WEEK = timedelta(hours=170)


def _make_user(session, name="Test User"):
    _COUNTER["n"] += 1
    user = User(
        email=f"analytics-route-user{_COUNTER['n']}@example.com",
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


def _add_member(session, board, user, role="member"):
    session.add(BoardMembership(board_id=board.id, user_id=user.id, role=role))
    session.flush()


def _make_column(session, board, user, name="To Do", position=0, is_done_column=False):
    column = BoardColumn(
        board_id=board.id,
        name=name,
        position=position,
        created_by=user.id,
        is_done_column=is_done_column,
    )
    session.add(column)
    session.flush()
    return column


def _make_card(session, column, user, title="A card", age=None, created_by=None, updated_by=None):
    now = datetime.now(timezone.utc)
    entered_at = now - age if age is not None else now
    card = Card(
        column_id=column.id,
        title=title,
        position=0,
        created_by=created_by or user.id,
        column_entered_at=entered_at,
        created_at=entered_at,
        updated_at=entered_at,
        updated_by=updated_by,
    )
    session.add(card)
    session.flush()
    return card


def _make_comment(session, card, author, age=None):
    now = datetime.now(timezone.utc)
    comment = Comment(
        card_id=card.id,
        author_id=author.id,
        body="A comment",
        created_at=now - age if age is not None else now,
    )
    session.add(comment)
    session.flush()
    return comment


def _auth_headers(user):
    return {"Authorization": f"Bearer {generate_token(user.id)}"}


def test_get_analytics_returns_per_column_card_counts(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner)
    todo = _make_column(session, board, owner, name="To Do", position=0)
    doing = _make_column(session, board, owner, name="Doing", position=1)
    _make_card(session, todo, owner, title="One")
    _make_card(session, todo, owner, title="Two")
    _make_card(session, doing, owner, title="Three")

    client = app.test_client()
    response = client.get(f"/api/boards/{board.id}/analytics", headers=_auth_headers(owner))

    assert response.status_code == 200
    data = response.get_json()["data"]
    counts = {c["name"]: c["card_count"] for c in data["columns"]}
    assert counts == {"To Do": 2, "Doing": 1}


def test_get_analytics_completed_this_week_counts_only_done_column_cards_in_window(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner)
    done = _make_column(session, board, owner, name="Done", position=0, is_done_column=True)
    _make_card(session, done, owner, title="Finished recently", age=_WITHIN_THIS_WEEK)
    _make_card(session, done, owner, title="Finished long ago", age=_OUTSIDE_THIS_WEEK)

    client = app.test_client()
    response = client.get(f"/api/boards/{board.id}/analytics", headers=_auth_headers(owner))

    assert response.status_code == 200
    assert response.get_json()["data"]["completed_this_week"] == 1


def test_get_analytics_completed_this_week_is_zero_without_done_column(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner)
    todo = _make_column(session, board, owner)
    _make_card(session, todo, owner)

    client = app.test_client()
    response = client.get(f"/api/boards/{board.id}/analytics", headers=_auth_headers(owner))

    assert response.status_code == 200
    assert response.get_json()["data"]["completed_this_week"] == 0


def test_get_analytics_member_activity_includes_every_member(app, session):
    owner = _make_user(session, name="Owner")
    quiet_member = _make_user(session, name="Quiet Member")
    board = _make_board(session, owner)
    _add_member(session, board, quiet_member)
    column = _make_column(session, board, owner)
    card = _make_card(session, column, owner, title="Owner's card", age=_WITHIN_THIS_WEEK)
    _make_comment(session, card, owner, age=_WITHIN_THIS_WEEK)

    client = app.test_client()
    response = client.get(f"/api/boards/{board.id}/analytics", headers=_auth_headers(owner))

    assert response.status_code == 200
    activity = {
        row["name"]: row for row in response.get_json()["data"]["member_activity"]
    }
    assert set(activity) == {"Owner", "Quiet Member"}
    assert activity["Owner"]["cards_created"] == 1
    assert activity["Owner"]["comments_authored"] == 1
    assert activity["Quiet Member"] == {
        "user_id": str(quiet_member.id),
        "name": "Quiet Member",
        "cards_created": 0,
        "cards_updated": 0,
        "comments_authored": 0,
    }


def test_get_analytics_member_activity_excludes_activity_outside_this_week(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner)
    column = _make_column(session, board, owner)
    _make_card(session, column, owner, title="Old card", age=_OUTSIDE_THIS_WEEK)

    client = app.test_client()
    response = client.get(f"/api/boards/{board.id}/analytics", headers=_auth_headers(owner))

    assert response.status_code == 200
    activity = response.get_json()["data"]["member_activity"][0]
    assert activity["cards_created"] == 0


def test_get_analytics_member_activity_counts_updates_as_well_as_creation(app, session):
    creator = _make_user(session, name="Creator")
    mover = _make_user(session, name="Mover")
    board = _make_board(session, creator)
    _add_member(session, board, mover)
    column = _make_column(session, board, creator)
    _make_card(
        session,
        column,
        creator,
        title="Moved card",
        age=_WITHIN_THIS_WEEK,
        created_by=creator.id,
        updated_by=mover.id,
    )

    client = app.test_client()
    response = client.get(f"/api/boards/{board.id}/analytics", headers=_auth_headers(creator))

    assert response.status_code == 200
    activity = {
        row["name"]: row for row in response.get_json()["data"]["member_activity"]
    }
    assert activity["Creator"]["cards_created"] == 1
    assert activity["Creator"]["cards_updated"] == 0
    assert activity["Mover"]["cards_created"] == 0
    assert activity["Mover"]["cards_updated"] == 1


def test_get_analytics_forbidden_for_non_member(app, session):
    owner = _make_user(session, name="Owner")
    outsider = _make_user(session, name="Outsider")
    board = _make_board(session, owner)

    client = app.test_client()
    response = client.get(f"/api/boards/{board.id}/analytics", headers=_auth_headers(outsider))

    assert response.status_code == 403


def test_get_analytics_not_found_for_unknown_board(app, session):
    user = _make_user(session)
    client = app.test_client()

    response = client.get(
        "/api/boards/00000000-0000-0000-0000-000000000000/analytics",
        headers=_auth_headers(user),
    )

    assert response.status_code == 404


def test_get_analytics_requires_authentication(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner)
    client = app.test_client()

    response = client.get(f"/api/boards/{board.id}/analytics")

    assert response.status_code == 401


def test_set_done_column_designates_column_and_clears_previous(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner)
    first_done = _make_column(session, board, owner, name="Shipped", position=0, is_done_column=True)
    second = _make_column(session, board, owner, name="Done", position=1)

    client = app.test_client()
    response = client.patch(
        f"/api/boards/{board.id}/done-column",
        json={"column_id": str(second.id)},
        headers=_auth_headers(owner),
    )

    assert response.status_code == 200
    assert response.get_json()["data"]["is_done_column"] is True

    session.refresh(first_done)
    session.refresh(second)
    assert first_done.is_done_column is False
    assert second.is_done_column is True


def test_set_done_column_requires_member_role(app, session):
    owner = _make_user(session, name="Owner")
    viewer = _make_user(session, name="Viewer")
    board = _make_board(session, owner)
    _add_member(session, board, viewer, role="viewer")
    column = _make_column(session, board, owner)

    client = app.test_client()
    response = client.patch(
        f"/api/boards/{board.id}/done-column",
        json={"column_id": str(column.id)},
        headers=_auth_headers(viewer),
    )

    assert response.status_code == 403


def test_set_done_column_not_found_for_column_on_different_board(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner)
    other_board = _make_board(session, owner, name="Other board")
    foreign_column = _make_column(session, other_board, owner)

    client = app.test_client()
    response = client.patch(
        f"/api/boards/{board.id}/done-column",
        json={"column_id": str(foreign_column.id)},
        headers=_auth_headers(owner),
    )

    assert response.status_code == 404


def test_clear_done_column_clears_flag(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner)
    done = _make_column(session, board, owner, name="Done", is_done_column=True)

    client = app.test_client()
    response = client.delete(f"/api/boards/{board.id}/done-column", headers=_auth_headers(owner))

    assert response.status_code == 204
    session.refresh(done)
    assert done.is_done_column is False


def test_clear_done_column_is_a_noop_without_a_done_column(app, session):
    owner = _make_user(session)
    board = _make_board(session, owner)
    _make_column(session, board, owner)

    client = app.test_client()
    response = client.delete(f"/api/boards/{board.id}/done-column", headers=_auth_headers(owner))

    assert response.status_code == 204
