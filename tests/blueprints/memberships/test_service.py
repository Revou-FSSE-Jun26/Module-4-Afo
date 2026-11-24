"""Unit tests for `app/blueprints/memberships/service.py` (Membership_Service).

Exercises the service functions directly against the test database (per
the `session` fixture in `conftest.py`), rather than through HTTP, since
the `memberships` routes (Task 9.3) aren't implemented yet.

See tasks.md Task 9.2 and requirements.md Requirement 4 (Board Membership
Management).
"""

import pytest

from app.blueprints.memberships import service as membership_service
from app.exceptions import (
    InsufficientRoleException,
    MembershipAlreadyExistsException,
    MembershipNotFoundException,
    NotBoardMemberException,
    SoleOwnerConflictException,
    UserNotFoundException,
)
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.user import User

_COUNTER = {"n": 0}


def _make_user(session, name="Test User"):
    _COUNTER["n"] += 1
    user = User(
        email=f"user{_COUNTER['n']}@example.com",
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


def _add_membership(session, board, user, role):
    membership = BoardMembership(board_id=board.id, user_id=user.id, role=role)
    session.add(membership)
    session.flush()
    return membership


def test_invite_member_creates_membership_with_requested_role(session):
    owner = _make_user(session)
    invitee = _make_user(session)
    board = _make_board_with_membership(session, owner)

    membership = membership_service.invite_member(
        board.id, {"email": invitee.email, "role": "member"}, owner
    )

    assert membership.board_id == board.id
    assert membership.user_id == invitee.id
    assert membership.role == "member"
    assert (
        BoardMembership.query.filter_by(board_id=board.id, user_id=invitee.id).first()
        is not None
    )


@pytest.mark.parametrize("role", ["member", "viewer"])
def test_invite_member_rejects_non_owner(session, role):
    owner = _make_user(session)
    non_owner = _make_user(session)
    invitee = _make_user(session)
    board = _make_board_with_membership(session, owner)
    _add_membership(session, board, non_owner, role)

    with pytest.raises(InsufficientRoleException):
        membership_service.invite_member(
            board.id, {"email": invitee.email, "role": "member"}, non_owner
        )


def test_invite_member_rejects_non_member_requester(session):
    owner = _make_user(session)
    outsider = _make_user(session)
    invitee = _make_user(session)
    board = _make_board_with_membership(session, owner)

    with pytest.raises(NotBoardMemberException):
        membership_service.invite_member(
            board.id, {"email": invitee.email, "role": "member"}, outsider
        )


def test_invite_member_raises_user_not_found_for_unknown_email(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)

    with pytest.raises(UserNotFoundException):
        membership_service.invite_member(
            board.id, {"email": "nobody@example.com", "role": "member"}, owner
        )


def test_invite_member_raises_conflict_for_existing_membership(session):
    owner = _make_user(session)
    member = _make_user(session)
    board = _make_board_with_membership(session, owner)
    _add_membership(session, board, member, "viewer")

    with pytest.raises(MembershipAlreadyExistsException):
        membership_service.invite_member(
            board.id, {"email": member.email, "role": "member"}, owner
        )


def test_list_members_returns_user_name_and_email(session):
    owner = _make_user(session, name="Owner Name")
    member = _make_user(session, name="Member Name")
    board = _make_board_with_membership(session, owner)
    _add_membership(session, board, member, "member")

    members = membership_service.list_members(board.id, owner)

    by_user_id = {m.user_id: m for m in members}
    assert by_user_id[owner.id].name == "Owner Name"
    assert by_user_id[owner.id].email == owner.email
    assert by_user_id[owner.id].role == "owner"
    assert by_user_id[member.id].name == "Member Name"
    assert by_user_id[member.id].role == "member"


def test_list_members_rejects_non_member(session):
    owner = _make_user(session)
    outsider = _make_user(session)
    board = _make_board_with_membership(session, owner)

    with pytest.raises(NotBoardMemberException):
        membership_service.list_members(board.id, outsider)


def test_change_role_updates_target_membership(session):
    owner = _make_user(session)
    member = _make_user(session)
    board = _make_board_with_membership(session, owner)
    _add_membership(session, board, member, "member")

    updated = membership_service.change_role(
        board.id, member.id, {"role": "viewer"}, owner
    )

    assert updated.role == "viewer"


@pytest.mark.parametrize("role", ["member", "viewer"])
def test_change_role_rejects_non_owner(session, role):
    owner = _make_user(session)
    non_owner = _make_user(session)
    member = _make_user(session)
    board = _make_board_with_membership(session, owner)
    _add_membership(session, board, non_owner, role)
    _add_membership(session, board, member, "member")

    with pytest.raises(InsufficientRoleException):
        membership_service.change_role(
            board.id, member.id, {"role": "viewer"}, non_owner
        )


def test_change_role_raises_not_found_for_missing_membership(session):
    owner = _make_user(session)
    stranger = _make_user(session)
    board = _make_board_with_membership(session, owner)

    with pytest.raises(MembershipNotFoundException):
        membership_service.change_role(
            board.id, stranger.id, {"role": "viewer"}, owner
        )


def test_change_role_rejects_sole_owner_demotion(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)

    with pytest.raises(SoleOwnerConflictException):
        membership_service.change_role(board.id, owner.id, {"role": "member"}, owner)

    assert BoardMembership.query.filter_by(board_id=board.id, user_id=owner.id).first().role == "owner"


def test_remove_member_deletes_membership(session):
    owner = _make_user(session)
    member = _make_user(session)
    board = _make_board_with_membership(session, owner)
    _add_membership(session, board, member, "member")

    membership_service.remove_member(board.id, member.id, owner)

    assert (
        BoardMembership.query.filter_by(board_id=board.id, user_id=member.id).first()
        is None
    )


@pytest.mark.parametrize("role", ["member", "viewer"])
def test_remove_member_rejects_non_owner(session, role):
    owner = _make_user(session)
    non_owner = _make_user(session)
    member = _make_user(session)
    board = _make_board_with_membership(session, owner)
    _add_membership(session, board, non_owner, role)
    _add_membership(session, board, member, "member")

    with pytest.raises(InsufficientRoleException):
        membership_service.remove_member(board.id, member.id, non_owner)


def test_remove_member_raises_not_found_for_missing_membership(session):
    owner = _make_user(session)
    stranger = _make_user(session)
    board = _make_board_with_membership(session, owner)

    with pytest.raises(MembershipNotFoundException):
        membership_service.remove_member(board.id, stranger.id, owner)


def test_remove_member_rejects_sole_owner_removal(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)

    with pytest.raises(SoleOwnerConflictException):
        membership_service.remove_member(board.id, owner.id, owner)

    assert (
        BoardMembership.query.filter_by(board_id=board.id, user_id=owner.id).first()
        is not None
    )
