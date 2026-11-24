"""Shared board-derivation and role-hierarchy authorization helper.

Implements `derive_board_id(resource)` and `require_role(user, board_id,
minimum_role)`, per design.md -> Components and Interfaces -> Shared
authorization helper, and Requirement 12 (Cross-Resource Authorization
Consistency). Every mutating/read service method on a Column, Card, Label,
Comment, or Attachment is expected to resolve the target resource first
(raising a not-found exception on a missing/mismatched id, per R12.2), then
call `derive_board_id` followed by `require_role`, so the owning Board is
always derived from the resource's actual parent chain rather than trusted
from a client-supplied path segment (R12.1, R12.3, R12.4).
"""

from app.exceptions import (
    InsufficientRoleException,
    InvalidAssigneeException,
    NotBoardMemberException,
)
from app.models.attachment import Attachment
from app.models.board_membership import BoardMembership
from app.models.card import Card
from app.models.column import BoardColumn
from app.models.comment import Comment
from app.models.label import Label

# owner > member > viewer, per design.md and Requirements 12.3/12.4.
ROLE_RANK = {
    "viewer": 1,
    "member": 2,
    "owner": 3,
}


def derive_board_id(resource):
    """Follow `resource`'s parent-child chain to its owning Board's id.

    - `BoardColumn` / `Label`: own `board_id`.
    - `Card`: `column.board_id` (via the Card -> BoardColumn relationship).
    - `Comment` / `Attachment`: `card.column.board_id`.

    Raises `TypeError` for any other resource type, since no parent-child
    chain to a Board is defined for it.
    """
    if isinstance(resource, (BoardColumn, Label)):
        return resource.board_id
    if isinstance(resource, Card):
        return resource.column.board_id
    if isinstance(resource, (Comment, Attachment)):
        return resource.card.column.board_id
    raise TypeError(
        f"derive_board_id does not support resources of type "
        f"{type(resource).__name__!r}"
    )


def require_role(user, board_id, minimum_role):
    """Load `user`'s `BoardMembership` for `board_id` and enforce `minimum_role`.

    Raises `NotBoardMemberException` if `user` has no membership on
    `board_id` (R12.4). Raises `InsufficientRoleException` if the
    membership's role is ranked below `minimum_role` in the hierarchy
    `owner > member > viewer` (R12.3). Returns the `BoardMembership` row
    otherwise, so callers can reuse its `role`/`user_id` without a second
    query.
    """
    membership = BoardMembership.query.filter_by(
        board_id=board_id, user_id=user.id
    ).first()
    if membership is None:
        raise NotBoardMemberException()
    if ROLE_RANK[membership.role] < ROLE_RANK[minimum_role]:
        raise InsufficientRoleException()
    return membership


def require_board_membership(user_id, board_id):
    """Check that `user_id` (the *target* of an assignment, not the
    requester) holds any `BoardMembership` (any Role) on `board_id`
    (R16.4).

    Raises `InvalidAssigneeException` if no such membership exists.
    Unlike `require_role`, this never checks a role hierarchy and never
    checks the requester — `card_service.update_card` already calls
    `require_role` separately for the requester's own permission to make
    the assignment (R16.5).
    """
    exists = (
        BoardMembership.query.filter_by(board_id=board_id, user_id=user_id).first()
        is not None
    )
    if not exists:
        raise InvalidAssigneeException()
