"""Business logic for the `cards` blueprint (Card_Service).

See design.md "`cards` blueprint — Card_Service" and "Card staleness
computation", and requirements.md Requirement 7 (Card Management),
Requirement 8 (Card Move and Reorder), and Requirement 13 (Card Staleness
Indicator).

Per R12.2 ("not-found before authorization"), `get_card`, `update_card`,
and `delete_card` resolve the target Card against `column_id`/`board_id`
first — raising `CardNotFoundException` on a missing/mismatched id —
before checking the caller's role. `create_card` has no existing Card to
resolve, but still resolves the path's Column against `board_id` first
(R7.8). `move_card`'s route has no `column_id` path segment, so it
resolves the Card by joining through its Column to `board_id` instead
(R7.7, R12.2).
"""

from datetime import datetime, timezone
from decimal import ROUND_DOWN, Decimal

from marshmallow import ValidationError
from sqlalchemy import func

from app.authorization import require_board_membership, require_role
from app.blueprints.notifications import service as notification_service
from app.exceptions import (
    CardNotFoundException,
    ColumnNotFoundException,
    CrossBoardReferenceException,
    StalePositionException,
)
from app.extensions import db
from app.models.board import Board
from app.models.card import Card
from app.models.card_label import CardLabel
from app.models.column import BoardColumn
from app.models.comment import Comment

#: Threshold, in hours, at or above which a Card is considered stale (R13.4).
STALE_THRESHOLD_HOURS = 120


def compute_staleness(column_entered_at, now):
    """Derives `(is_stale, days_in_column)` for a Card from
    `column_entered_at` and `now` (R13.4, R13.5, R13.6).

    `is_stale` is `True` once `STALE_THRESHOLD_HOURS` (120) hours have
    elapsed. `days_in_column` is the elapsed hours / 24, floored to 2
    decimal places and clamped at `Decimal("0.00")` so a `now` earlier
    than `column_entered_at` never yields a negative value.
    """
    elapsed_hours = max((now - column_entered_at).total_seconds() / 3600, 0)
    is_stale = elapsed_hours >= STALE_THRESHOLD_HOURS
    days_in_column = Decimal(elapsed_hours / 24).quantize(
        Decimal("0.01"), rounding=ROUND_DOWN
    )
    return is_stale, max(days_in_column, Decimal("0.00"))


def _get_column_or_404(board_id, column_id):
    """Loads the Column by `column_id` scoped to `board_id`.

    Raises `ColumnNotFoundException` if it doesn't exist, or belongs to
    a different Board (R7.8).
    """
    column = BoardColumn.query.filter_by(id=column_id, board_id=board_id).first()
    if column is None:
        raise ColumnNotFoundException()
    return column


def _get_card_or_404(board_id, column_id, card_id):
    """Loads the Card by `card_id` scoped to both `column_id` and
    `board_id`.

    Raises `CardNotFoundException` if it doesn't exist, is soft-deleted,
    belongs to a different Column, or `column_id` itself doesn't belong
    to `board_id` (R7.7, R12.2).
    """
    card = (
        Card.query.join(BoardColumn, Card.column_id == BoardColumn.id)
        .filter(
            Card.id == card_id,
            Card.column_id == column_id,
            Card.deleted_at.is_(None),
            BoardColumn.board_id == board_id,
        )
        .first()
    )
    if card is None:
        raise CardNotFoundException()
    return card


def _get_card_by_board_or_404(board_id, card_id):
    """Loads the Card by `card_id`, joining through its Column to confirm
    it belongs to `board_id`.

    Used by `move_card`, whose route has no `column_id` path segment.
    Raises `CardNotFoundException` if it doesn't exist, is soft-deleted,
    or its Column doesn't belong to `board_id` (R7.7, R12.2).
    """
    card = (
        Card.query.join(BoardColumn, Card.column_id == BoardColumn.id)
        .filter(
            Card.id == card_id,
            Card.deleted_at.is_(None),
            BoardColumn.board_id == board_id,
        )
        .first()
    )
    if card is None:
        raise CardNotFoundException()
    return card


def _attach_computed_fields(card):
    """Attaches `label_ids`/`comment_count`/`is_stale`/`days_in_column` to
    `card`, the same read-time computed fields `CardResponseSchema`
    expects on every Card response (R7.4, R13.5, R13.6) — not just
    `get_card`'s, since `CardResponseSchema` is also used to dump
    `create_card`/`update_card`/`move_card`'s result directly.
    """
    label_ids = [
        row.label_id
        for row in CardLabel.query.filter_by(card_id=card.id).all()
    ]
    comment_count = Comment.query.filter_by(card_id=card.id).count()
    is_stale, days_in_column = compute_staleness(
        card.column_entered_at, datetime.now(timezone.utc)
    )

    card.label_ids = label_ids
    card.comment_count = comment_count
    card.is_stale = is_stale
    card.days_in_column = days_in_column
    return card


def create_card(board_id, column_id, data, current_user):
    """Creates a Card in the Column identified by `column_id` on
    `board_id`, appended after its existing Cards (R7.1, R13.1).

    Resolves the Column against `board_id` first (R7.8); requires at
    least `member` (R7.6). The new Card's `order` is one greater than
    the current max among its live (non-deleted) siblings in the
    Column, or `0` if empty; `column_entered_at` is set to the creation
    timestamp (R13.1).
    """
    _get_column_or_404(board_id, column_id)
    require_role(current_user, board_id, "member")

    max_order = (
        db.session.query(func.max(Card.order))
        .filter_by(column_id=column_id, deleted_at=None)
        .scalar()
    )
    next_order = 0.0 if max_order is None else max_order + 1

    card = Card(
        column_id=column_id,
        title=data["title"],
        description=data.get("description"),
        due_date=data.get("due_date"),
        order=next_order,
        created_by=current_user.id,
    )
    db.session.add(card)
    db.session.commit()
    return _attach_computed_fields(card)


def get_card(board_id, column_id, card_id, current_user):
    """Returns the Card identified by `card_id` on `column_id`/`board_id`,
    together with its `label_ids`, `comment_count`, `is_stale`, and
    `days_in_column` (R7.4, R13.5).

    Resolves the Card first (R7.7, R12.2); requires at least `viewer`
    (R7.4 "any Role"). `is_stale`/`days_in_column` are computed at read
    time via `compute_staleness` (R13.6) and attached to the Card
    instance so `CardResponseSchema` can dump them directly.
    """
    card = _get_card_or_404(board_id, column_id, card_id)
    require_role(current_user, board_id, "viewer")

    return _attach_computed_fields(card)


def update_card(board_id, column_id, card_id, data, current_user):
    """Updates the title/description/due_date/assignee_id of the Card
    identified by `card_id` on `column_id`/`board_id` (R7.3, R16.1, R16.2).

    Resolves the Card first (R7.7, R12.2); requires at least `member`
    (R7.6, R16.5). Only fields present in `data` are applied, since
    `UpdateCardSchema` makes every field optional for a partial update.

    When `assignee_id` is present: a non-null value is validated via
    `require_board_membership` (R16.4) before being assigned — replacing
    any existing Assignee rather than adding to it, since `assignee_id` is
    a single nullable column (R16.7); `None` clears the Assignee (R16.2).
    If the new Assignee differs from the Card's previous Assignee and
    from `current_user` themself, `notification_service.notify_card_assigned`
    is called so the newly assigned User is notified (R17.2) — a no-op
    reassignment, a clear, or assigning the Card to oneself never
    notifies.
    """
    card = _get_card_or_404(board_id, column_id, card_id)
    require_role(current_user, board_id, "member")

    if "title" in data:
        card.title = data["title"]
    if "description" in data:
        card.description = data["description"]
    if "due_date" in data:
        card.due_date = data["due_date"]
    if "assignee_id" in data:
        new_assignee_id = data["assignee_id"]
        previous_assignee_id = card.assignee_id
        if new_assignee_id is not None:
            require_board_membership(new_assignee_id, board_id)
        card.assignee_id = new_assignee_id

        if (
            new_assignee_id is not None
            and new_assignee_id != previous_assignee_id
            and new_assignee_id != current_user.id
        ):
            notification_service.notify_card_assigned(
                card, new_assignee_id, current_user
            )
    card.updated_by = current_user.id
    db.session.commit()
    return _attach_computed_fields(card)


def delete_card(board_id, column_id, card_id, current_user):
    """Deletes the Card identified by `card_id` on `column_id`/`board_id`
    (R7.5).

    Resolves the Card first (R7.7, R12.2); requires at least `member`
    (R7.6). Deleting cascades to the Card's Comments, Attachments, and
    Label associations via FK `ON DELETE CASCADE`.
    """
    card = _get_card_or_404(board_id, column_id, card_id)
    require_role(current_user, board_id, "member")

    db.session.delete(card)
    db.session.commit()


def move_card(board_id, card_id, data, current_user):
    """Moves the Card identified by `card_id` on `board_id` to
    `data["target_column_id"]`/`data["target_position"]` (R8.1).

    Resolves the Card by joining through its Column to `board_id` first
    (R7.7, R12.2 — the route has no `column_id` path segment); requires
    at least `member` (R8.7).

    Resolves `target_column_id` as a bare Column lookup (not scoped to
    `board_id`): a Column id that doesn't exist anywhere raises
    `ColumnNotFoundException` (R8.4), while one that exists but belongs
    to a different Board raises `CrossBoardReferenceException` (R8.3) —
    since the Card was already resolved against `board_id`, this is
    exactly the "target Column isn't on the Card's Board" case.

    Locks the Card rows of the source and target Columns together
    (`SELECT ... FOR UPDATE`, ordered by `order`; a single lock when
    source and target are the same Column) before validating
    `target_position` against the target Column's siblings (R8.1, R8.5)
    and re-checking `data["version"]` against the Card's stored
    `version` (R8.6) — locking first means both checks run against a
    consistent snapshot rather than a count/version read taken before
    the lock. Raises `ValidationError` or `StalePositionException`
    without writing anything on either failure.

    Computes the new `order` as the midpoint of the Cards that will
    flank the move (see `_compute_reordered_order`), updates the
    moved Card's `column_id`/`order`/`version`, sets
    `column_entered_at` to now only when the target Column differs from
    the Card's current one (R13.2, R13.3), and commits in one
    transaction (R8.2).
    """
    card = _get_card_by_board_or_404(board_id, card_id)
    require_role(current_user, board_id, "member")

    target_column_id = data["target_column_id"]
    target_column = BoardColumn.query.filter_by(id=target_column_id).first()
    if target_column is None:
        raise ColumnNotFoundException()
    if target_column.board_id != board_id:
        raise CrossBoardReferenceException()

    # Lock the Card rows of the source and target Columns (a single lock
    # when they're the same Column) so a concurrent move can't change
    # either Column's order while this one is being computed/applied.
    column_ids = {card.column_id, target_column.id}
    locked_cards = (
        Card.query.filter(
            Card.column_id.in_(column_ids), Card.deleted_at.is_(None)
        )
        .order_by(Card.order)
        .with_for_update()
        .all()
    )

    siblings = [
        c for c in locked_cards if c.column_id == target_column.id and c.id != card.id
    ]

    target_position = data["target_position"]
    max_position = len(siblings)
    if not (0 <= target_position <= max_position):
        raise ValidationError(
            {
                "target_position": [
                    f"Must be between 0 and {max_position}, inclusive."
                ]
            }
        )

    if card.version != data["version"]:
        raise StalePositionException()

    changing_column = target_column.id != card.column_id
    card.column_id = target_column.id
    card.order = _compute_reordered_order(siblings, target_position)
    card.version += 1
    card.updated_by = current_user.id
    if changing_column:
        card.column_entered_at = datetime.now(timezone.utc)
    db.session.commit()
    return _attach_computed_fields(card)


def _compute_reordered_order(siblings, target_position):
    """Computes the `order` for a Card moving to `target_position`,
    given `siblings` (every other Card in the target Column, ordered by
    `order`, excluding the Card being moved).

    Takes the midpoint of the two Cards that will flank the move. At
    either end (no flanking Card on that side), falls back to a +/-1 gap
    from the one remaining neighbor.

    `order` is constrained non-negative (`ck_cards_order_non_negative`),
    so inserting before a neighbor already at `order == 0` can't use
    `order - 1`. Instead, that neighbor is shifted up — to the
    midpoint with its own next sibling, or by a full step if it has
    none — freeing its old order for the moved Card. Its `version`
    is bumped too, since its `order` just changed: a client holding
    the stale version must not be able to overwrite it undetected.
    """
    if not siblings:
        return 0.0

    if target_position == 0:
        after = siblings[0]
        if after.order > 0:
            return after.order / 2

        vacated_order = after.order
        next_after = siblings[1] if len(siblings) > 1 else None
        after.order = (
            (after.order + next_after.order) / 2
            if next_after is not None
            else after.order + 1
        )
        after.version += 1
        return vacated_order

    if target_position >= len(siblings):
        return siblings[-1].order + 1

    before = siblings[target_position - 1]
    after = siblings[target_position]
    return (before.order + after.order) / 2


def list_my_cards(user):
    """Returns every Card assigned to `user`, across every Board, ordered
    by `due_date` ascending with nulls last (R22.1, R22.3).

    No separate BoardMembership re-check is needed: R16.6 already
    guarantees a Card's Assignee is always a current member of its
    Board — a removed membership clears `assignee_id` in the same
    transaction — so a stale "member of a Board I've been removed from"
    case cannot occur here. Attaches `board_id`/`board_name` plus the
    same computed fields `_attach_computed_fields` adds elsewhere, so
    `MyTaskCardSchema` (which extends the Board-detail
    `CardSummarySchema`) can dump the result directly.
    """
    rows = (
        db.session.query(Card, Board.id, Board.name)
        .join(BoardColumn, Card.column_id == BoardColumn.id)
        .join(Board, BoardColumn.board_id == Board.id)
        .filter(Card.assignee_id == user.id, Card.deleted_at.is_(None))
        .order_by(Card.due_date.asc().nullslast())
        .all()
    )

    cards = []
    for card, board_id, board_name in rows:
        _attach_computed_fields(card)
        card.board_id = board_id
        card.board_name = board_name
        cards.append(card)
    return cards
