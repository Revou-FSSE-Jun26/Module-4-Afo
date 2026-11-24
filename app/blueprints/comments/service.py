"""Business logic for the `comments` blueprint (Comment_Service).

See design.md "`comments` blueprint — Comment_Service" and requirements.md
Requirement 10 (Card Comments).

`add_comment`, `list_comments`, and `delete_comment` are implemented here
(Task 16.2).

Per Requirement 12.2 ("not-found before authorization"), every function
resolves the target resource against the request path first — raising
`CardNotFoundException`/`CommentNotFoundException` if it does not exist or
belongs to a different Card/Board — before calling `require_role`. The
`comments` routes are `/api/boards/<board_id>/cards/<card_id>/comments...`
with no `column_id` path segment, so the Card is resolved by joining
through its Column to `board_id`, mirroring
`app/blueprints/cards/service.py`'s `_get_card_by_board_or_404`.
"""

from app.authorization import require_role
from app.blueprints.notifications import service as notification_service
from app.exceptions import (
    CardNotFoundException,
    CommentDeleteForbiddenException,
    CommentEditForbiddenException,
    CommentNotFoundException,
)
from app.extensions import db
from app.models.card import Card
from app.models.column import BoardColumn
from app.models.comment import Comment


def _get_card_or_404(board_id, card_id):
    """Loads the `Card` identified by `card_id`, joining through its
    Column to confirm it belongs to `board_id`.

    Raises `CardNotFoundException` if no such Card exists, or if its
    Column does not belong to `board_id` (R12.2).
    """
    card = (
        Card.query.join(BoardColumn, Card.column_id == BoardColumn.id)
        .filter(Card.id == card_id, BoardColumn.board_id == board_id)
        .first()
    )
    if card is None:
        raise CardNotFoundException()
    return card


def _get_comment_or_404(board_id, card_id, comment_id):
    """Loads the `Comment` identified by `comment_id` scoped to both
    `card_id` and (transitively, via Card -> Column) `board_id`.

    Raises `CommentNotFoundException` if no such Comment exists, if it
    belongs to a different Card than `card_id`, or if `card_id` itself
    does not belong to `board_id` (R10.7, R12.2).
    """
    comment = (
        Comment.query.join(Card, Comment.card_id == Card.id)
        .join(BoardColumn, Card.column_id == BoardColumn.id)
        .filter(
            Comment.id == comment_id,
            Comment.card_id == card_id,
            BoardColumn.board_id == board_id,
        )
        .first()
    )
    if comment is None:
        raise CommentNotFoundException()
    return comment


def add_comment(board_id, card_id, data, current_user):
    """Adds a Comment to the Card identified by `card_id` on `board_id`
    (R10.1).

    Resolves the Card against `board_id` first (`CardNotFoundException`
    if missing/mismatched, R12.2), then requires `current_user` to hold
    at least the `member` Role (R10.1, R10.6). Associates the Comment
    with `current_user` as its author; `created_at` is set by the model's
    `server_default=func.now()` (R10.1).

    Flushes (assigning the Comment's id) before calling
    `notification_service.notify_comment_added` (R17.1), which needs that
    id to exclude the just-added Comment from its own "earlier Comments"
    query; the Notification row(s) it inserts are committed together with
    the Comment in the single `db.session.commit()` below.
    """
    card = _get_card_or_404(board_id, card_id)
    require_role(current_user, board_id, "member")

    comment = Comment(
        card_id=card_id,
        author_id=current_user.id,
        body=data["body"],
    )
    db.session.add(comment)
    db.session.flush()

    notification_service.notify_comment_added(card, comment, current_user)

    db.session.commit()
    return comment


def list_comments(board_id, card_id, current_user):
    """Returns the Comments on the Card identified by `card_id` on
    `board_id`, ordered ascending by `created_at` (R10.2).

    Resolves the Card against `board_id` first (`CardNotFoundException`
    if missing/mismatched, R12.2), then requires `current_user` to hold
    at least the `viewer` Role (R10.2 "any Role").
    """
    _get_card_or_404(board_id, card_id)
    require_role(current_user, board_id, "viewer")

    return (
        Comment.query.filter_by(card_id=card_id)
        .order_by(Comment.created_at.asc())
        .all()
    )


def edit_comment(board_id, card_id, comment_id, data, current_user):
    """Edits the body of the Comment identified by `comment_id` on
    `card_id`/`board_id`.

    Resolves the Comment against `card_id`/`board_id` first
    (`CommentNotFoundException` if missing/mismatched, R10.7, R12.2), then
    requires `current_user` to hold at least the `viewer` Role to confirm
    membership on the Board (`NotBoardMemberException` otherwise).
    Editing, unlike deletion, is author-only: raises
    `CommentEditForbiddenException` if `current_user` did not author the
    Comment, regardless of Role (a Board owner may not edit someone
    else's Comment).
    """
    comment = _get_comment_or_404(board_id, card_id, comment_id)
    require_role(current_user, board_id, "viewer")

    if current_user.id != comment.author_id:
        raise CommentEditForbiddenException()

    comment.body = data["body"]
    db.session.commit()
    return comment


def delete_comment(board_id, card_id, comment_id, current_user):
    """Deletes the Comment identified by `comment_id` on `card_id`/
    `board_id` (R10.3).

    Resolves the Comment against `card_id`/`board_id` first
    (`CommentNotFoundException` if missing/mismatched, R10.7, R12.2),
    then requires `current_user` to hold at least the `viewer` Role to
    confirm membership on the Board (`NotBoardMemberException` otherwise).
    Reuses the `BoardMembership` returned by `require_role` to check the
    actual authorization rule without a second query: deletion is
    permitted only when `current_user` authored the Comment, or holds the
    `owner` Role — a `viewer` is always rejected regardless of authorship
    (R10.6), and a non-owner `member` who did not author the Comment is
    rejected as well (R10.4). Otherwise raises
    `CommentDeleteForbiddenException`.
    """
    comment = _get_comment_or_404(board_id, card_id, comment_id)
    membership = require_role(current_user, board_id, "viewer")

    is_author = current_user.id == comment.author_id
    is_owner = membership.role == "owner"
    if membership.role == "viewer" or not (is_author or is_owner):
        raise CommentDeleteForbiddenException()

    db.session.delete(comment)
    db.session.commit()
