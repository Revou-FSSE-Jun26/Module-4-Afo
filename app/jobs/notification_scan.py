"""Time-based Notification scanning: due/overdue and Stale Cards.

See design.md "Notifications (Requirement 17) -> Time-based generation"
and requirements.md Requirement 17.4/17.5. "Due" and "Stale" are
conditions of elapsed time rather than a single triggering write, so
unlike `notify_comment_added`/`notify_card_assigned`/`notify_board_invite`
(app/blueprints/notifications/service.py), this is not called from
another service after a write — it is registered as the
`flask scan-notifications` CLI command (app/__init__.py) for an external
scheduler (OS cron, a platform's scheduled-job feature) to invoke
periodically. It has no HTTP route of its own.
"""

from datetime import date, datetime, timezone

from sqlalchemy import func

from app.blueprints.cards.service import compute_staleness
from app.extensions import db
from app.models.card import Card
from app.models.notification import Notification


def _notify_once_per_day(card, type_, user_id):
    """Create a Notification of `type_` for `user_id` about `card`, unless
    one of that type already exists for this Card/User with `created_at`
    on today's calendar date (R17.4, R17.5: "at most once per calendar
    day" while the due/Stale condition holds, not once per scan and not
    only once ever).
    """
    today = date.today()
    already_notified = (
        Notification.query.filter(
            Notification.card_id == card.id,
            Notification.user_id == user_id,
            Notification.type == type_,
            func.date(Notification.created_at) == today,
        ).first()
        is not None
    )
    if already_notified:
        return

    if type_ == "card_due_soon":
        message = f'"{card.title}" is due.'
    else:
        message = f'"{card.title}" has been sitting in the same column for a while.'

    db.session.add(
        Notification(
            user_id=user_id,
            type=type_,
            message=message,
            board_id=card.column.board_id,
            card_id=card.id,
            actor_id=None,
        )
    )


def scan_due_and_stale_cards():
    """Create `card_due_soon`/`card_stale` Notifications for every
    assigned Card that is due-or-overdue, or Stale (R17.4, R17.5).

    Iterates every Card with a non-null `assignee_id`: a Card with no
    Assignee has no one to notify, so it is never a candidate. Commits
    once at the end so a single scan is one transaction.
    """
    today = date.today()
    now = datetime.now(timezone.utc)

    assigned_cards = Card.query.filter(Card.assignee_id.isnot(None)).all()
    for card in assigned_cards:
        if card.due_date is not None and card.due_date <= today:
            _notify_once_per_day(card, "card_due_soon", card.assignee_id)

        is_stale, _ = compute_staleness(card.column_entered_at, now)
        if is_stale:
            _notify_once_per_day(card, "card_stale", card.assignee_id)

    db.session.commit()
