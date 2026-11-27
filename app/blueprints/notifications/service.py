"""notification_service: Notification generation, listing, and read-state.

See design.md "Notifications (Requirement 17)" and requirements.md
Requirement 17 (Notifications).

`notify_comment_added`/`notify_card_assigned`/`notify_board_invite` are
called from other blueprints' services (`comment_service.add_comment`,
`card_service.update_card`, `membership_service.invite_member`) after the
triggering write. They only `db.session.add(...)` their Notification
row(s) and never call `db.session.commit()` themselves, so the inserted
row(s) are part of the same transaction as the triggering write — a
Notification is never persisted for a write that later rolls back
(R17.6).

`list_notifications`/`unread_count`/`mark_read`/`mark_all_read` scope
every query to `Notification.user_id == user.id` directly, so a
Notification belonging to a different User is simply never matched
(R17.7-R17.10) — there is no separate "ownership" check to bypass.
"""

from app.exceptions import NotificationNotFoundException
from app.extensions import db
from app.models.comment import Comment
from app.models.notification import Notification


def notify_comment_added(card, comment, actor):
    """Create a Notification for everyone involved with `card` except the
    Comment's own author (R17.1).

    The audience is `card`'s Assignee (if any) plus every distinct
    author of an earlier Comment on `card`, minus `actor` (the User who
    just added `comment`). `comment` must already be flushed (have an
    id) so it can be excluded from its own "earlier comments" query.
    """
    recipients = set()
    if card.assignee_id is not None:
        recipients.add(card.assignee_id)

    earlier_author_ids = (
        db.session.query(Comment.author_id)
        .filter(Comment.card_id == card.id, Comment.id != comment.id)
        .distinct()
        .all()
    )
    recipients.update(author_id for (author_id,) in earlier_author_ids)

    recipients.discard(actor.id)

    message = f'{actor.name} commented on "{card.title}"'
    for user_id in recipients:
        db.session.add(
            Notification(
                user_id=user_id,
                type="comment_added",
                message=message,
                board_id=card.column.board_id,
                card_id=card.id,
                actor_id=actor.id,
            )
        )


def notify_card_assigned(card, assignee_id, actor):
    """Create a Notification for a Card's newly assigned User (R17.2).

    The caller (`card_service.update_card`) only calls this once it has
    already confirmed the assignment changes who is responsible and that
    `assignee_id` differs from `actor`'s own id — a no-op assignment, a
    cleared Assignee, or self-assignment never reaches this function.
    """
    message = f'{actor.name} assigned you to "{card.title}"'
    db.session.add(
        Notification(
            user_id=assignee_id,
            type="card_assigned",
            message=message,
            board_id=card.column.board_id,
            card_id=card.id,
            actor_id=actor.id,
        )
    )


def notify_board_invite(board, invited_user, actor):
    """Create a Notification for a User just invited to `board` (R17.3)."""
    message = f'{actor.name} invited you to "{board.name}"'
    db.session.add(
        Notification(
            user_id=invited_user.id,
            type="board_invite",
            message=message,
            board_id=board.id,
            card_id=None,
            actor_id=actor.id,
        )
    )


def list_notifications(user, page, per_page):
    """Return a page of `user`'s own Notifications, newest first,
    together with the total count across every page (R17.7, R17.12).

    One `COUNT` query plus one `OFFSET`/`LIMIT` query, both scoped to
    `user.id` and ordered newest-first; the route computes `total_pages`
    from `total`/`per_page` rather than this function, since that's
    presentation, not data access.
    """
    query = Notification.query.filter_by(user_id=user.id).order_by(
        Notification.created_at.desc()
    )
    total = query.count()
    items = query.offset((page - 1) * per_page).limit(per_page).all()
    return items, total


def unread_count(user):
    """Return the number of `user`'s own unread Notifications (R17.8)."""
    return Notification.query.filter_by(user_id=user.id, is_read=False).count()


def mark_read(user, notification_id):
    """Mark one of `user`'s own Notifications as read (R17.9).

    Raises `NotificationNotFoundException` if `notification_id` doesn't
    exist, or belongs to a different User (R17.10): the lookup is scoped
    to `user.id` directly, so a Notification belonging to someone else is
    never matched in the first place, the same way a mismatched Column/
    Card id is handled elsewhere in this API.
    """
    notification = Notification.query.filter_by(
        id=notification_id, user_id=user.id
    ).first()
    if notification is None:
        raise NotificationNotFoundException()

    notification.is_read = True
    db.session.commit()
    return notification


def mark_all_read(user):
    """Mark every one of `user`'s own Notifications as read (R17.9)."""
    Notification.query.filter_by(user_id=user.id, is_read=False).update(
        {"is_read": True}
    )
    db.session.commit()
