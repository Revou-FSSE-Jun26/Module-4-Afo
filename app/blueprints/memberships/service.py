"""membership_service: BoardMembership invitation, listing, role change, and removal.

See design.md "`memberships` blueprint — Membership_Service" and
requirements.md Requirement 4 (Board Membership Management). Returns ORM
objects (with `name`/`email` attached as plain attributes for
`list_members`, since `BoardMembership` has no `name`/`email` columns of
its own); schema-based serialization happens only at the route layer
(Task 9.3), per `backend.md`'s separation between services and routes.
"""

from app.authorization import require_role
from app.blueprints.notifications import service as notification_service
from app.exceptions import (
    MembershipAlreadyExistsException,
    MembershipNotFoundException,
    SoleOwnerConflictException,
    UserNotFoundException,
)
from app.extensions import db
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.card import Card
from app.models.column import BoardColumn
from app.models.user import User


def _get_membership_or_404(board_id, user_id):
    """Load the BoardMembership for `(board_id, user_id)`.

    Raises `MembershipNotFoundException` if the target User has no
    BoardMembership on the Board (R4.7).
    """
    membership = BoardMembership.query.filter_by(
        board_id=board_id, user_id=user_id
    ).first()
    if membership is None:
        raise MembershipNotFoundException()
    return membership


def _ensure_sole_owner_preserved(board_id, membership):
    """Guard the sole-owner invariant before a role-change or removal (R4.9).

    Counts the Board's remaining `owner` BoardMemberships excluding
    `membership` itself; if that count would be zero, raises
    `SoleOwnerConflictException` instead of letting the caller mutate or
    delete `membership`.
    """
    remaining_owners = BoardMembership.query.filter(
        BoardMembership.board_id == board_id,
        BoardMembership.role == "owner",
        BoardMembership.id != membership.id,
    ).count()
    if remaining_owners == 0:
        raise SoleOwnerConflictException()


def invite_member(board_id, data, current_user):
    """Invite a registered User to a Board by email (R4.1).

    `require_role(..., "owner")` raises `NotBoardMemberException`/
    `InsufficientRoleException` for a non-member or `member`/`viewer`
    requester (R4.4). Raises `UserNotFoundException` if `data["email"]`
    matches no registered User (R4.3), or `MembershipAlreadyExistsException`
    if that User already has a BoardMembership on the Board (R4.2).
    Otherwise creates a new BoardMembership with `data["role"]`
    (restricted to `member`/`viewer` by `InviteMemberSchema`), calls
    `notification_service.notify_board_invite` so the invited User is
    notified (R17.3) within the same transaction, commits, and returns
    the BoardMembership.
    """
    require_role(current_user, board_id, "owner")

    user = db.session.query(User).filter(User.email == data["email"]).first()
    if user is None:
        raise UserNotFoundException()

    existing = BoardMembership.query.filter_by(
        board_id=board_id, user_id=user.id
    ).first()
    if existing is not None:
        raise MembershipAlreadyExistsException()

    membership = BoardMembership(
        board_id=board_id, user_id=user.id, role=data["role"]
    )
    db.session.add(membership)

    board = db.session.get(Board, board_id)
    notification_service.notify_board_invite(board, user, current_user)

    db.session.commit()
    return membership


def list_members(board_id, current_user):
    """Return every BoardMembership on `board_id` with User name/email (R4.10).

    `require_role(..., "viewer")` raises `NotBoardMemberException` for a
    requester with no BoardMembership on the Board (R4.11). Each returned
    BoardMembership has `name`/`email` attached as plain attributes
    (joined from `User`) for the route layer's `MembershipResponseSchema`
    to serialize alongside `user_id`, `role`, and `joined_at`.
    """
    require_role(current_user, board_id, "viewer")

    rows = (
        db.session.query(BoardMembership, User.name, User.email)
        .join(User, User.id == BoardMembership.user_id)
        .filter(BoardMembership.board_id == board_id)
        .all()
    )

    members = []
    for membership, name, email in rows:
        membership.name = name
        membership.email = email
        members.append(membership)
    return members


def change_role(board_id, user_id, data, current_user):
    """Change a member's Role to `data["role"]` (R4.6).

    `require_role(..., "owner")` raises `NotBoardMemberException`/
    `InsufficientRoleException` for a non-member or `member`/`viewer`
    requester (R4.4). Raises `MembershipNotFoundException` if `user_id`
    has no BoardMembership on the Board (R4.7), or
    `SoleOwnerConflictException` if changing that membership's Role would
    leave the Board with zero `owner` memberships (R4.9). Otherwise
    updates, commits, and returns the BoardMembership.
    """
    require_role(current_user, board_id, "owner")

    membership = _get_membership_or_404(board_id, user_id)
    _ensure_sole_owner_preserved(board_id, membership)

    membership.role = data["role"]
    db.session.commit()
    return membership


def remove_member(board_id, user_id, current_user):
    """Remove a member's BoardMembership (R4.8).

    `require_role(..., "owner")` raises `NotBoardMemberException`/
    `InsufficientRoleException` for a non-member or `member`/`viewer`
    requester (R4.4). Raises `MembershipNotFoundException` if `user_id`
    has no BoardMembership on the Board (R4.7), or
    `SoleOwnerConflictException` if removing that membership would leave
    the Board with zero `owner` memberships (R4.9). Otherwise, within the
    same transaction as the membership deletion, clears `assignee_id` on
    every Card on this Board currently assigned to `user_id` (R16.6), so
    a removed member is never left as the dangling Assignee of a Card
    they can no longer see. Then deletes the membership and commits.
    """
    require_role(current_user, board_id, "owner")

    membership = _get_membership_or_404(board_id, user_id)
    _ensure_sole_owner_preserved(board_id, membership)

    Card.query.filter(
        Card.column_id.in_(
            db.session.query(BoardColumn.id).filter_by(board_id=board_id)
        ),
        Card.assignee_id == user_id,
    ).update({"assignee_id": None}, synchronize_session=False)

    db.session.delete(membership)
    db.session.commit()
