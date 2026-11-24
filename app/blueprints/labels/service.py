"""Business logic for the `labels` blueprint (Label_Service).

See design.md "`labels` blueprint — Label_Service" and requirements.md
Requirement 9 (Label Management and Assignment).

Per Requirement 12.2 ("not-found before authorization"), `delete_label`
resolves the target `Label` against the path's `board_id` first —
raising `LabelNotFoundException` if it does not exist or belongs to a
different Board — before calling `require_role`. `create_label` has no
existing Label to resolve, so it checks `require_role` against the path's
`board_id` directly. `assign_label` and `remove_label_assignment`
resolve the Card against `board_id` first (`CardNotFoundException` if
missing/mismatched, since their routes have no `column_id` path
segment), then resolve the Label, before calling `require_role`.
"""

from app.authorization import require_role
from app.exceptions import (
    CardNotFoundException,
    CrossBoardReferenceException,
    LabelAssignmentNotFoundException,
    LabelNotFoundException,
)
from app.extensions import db
from app.models.card import Card
from app.models.card_label import CardLabel
from app.models.column import BoardColumn
from app.models.label import Label


def _get_label_or_404(board_id, label_id):
    """Loads the `Label` identified by `label_id` scoped to `board_id`.

    Raises `LabelNotFoundException` if no such Label exists, or if it
    belongs to a different Board than `board_id` (R9.9, R12.2).
    """
    label = Label.query.filter_by(id=label_id, board_id=board_id).first()
    if label is None:
        raise LabelNotFoundException()
    return label


def _get_card_by_board_or_404(board_id, card_id):
    """Loads the `Card` identified by `card_id`, joining through its
    Column to confirm it belongs to `board_id`.

    Used by `assign_label` and `remove_label_assignment`, whose routes
    have no `column_id` path segment. Raises `CardNotFoundException` if
    no such Card exists, or if its Column does not belong to `board_id`
    (R12.2).
    """
    card = (
        Card.query.join(BoardColumn, Card.column_id == BoardColumn.id)
        .filter(Card.id == card_id, BoardColumn.board_id == board_id)
        .first()
    )
    if card is None:
        raise CardNotFoundException()
    return card


def create_label(board_id, data, current_user):
    """Creates a Label on `board_id` (R9.1).

    Requires `current_user` to hold at least the `member` Role on
    `board_id` (R9.8); raises `NotBoardMemberException` or
    `InsufficientRoleException` otherwise. `name`/`color` validity is
    already enforced by `CreateLabelSchema` (R9.2).
    """
    require_role(current_user, board_id, "member")

    label = Label(
        board_id=board_id,
        name=data["name"],
        color=data["color"],
    )
    db.session.add(label)
    db.session.commit()
    return label


def list_labels(board_id, current_user):
    """Returns every Label defined on `board_id`, ordered by creation time
    (R9.10).

    Requires `current_user` to hold any Role (`viewer` minimum) on
    `board_id`; raises `NotBoardMemberException` otherwise.
    """
    require_role(current_user, board_id, "viewer")
    return Label.query.filter_by(board_id=board_id).order_by(Label.created_at).all()


def update_label(board_id, label_id, data, current_user):
    """Renames and/or recolors the Label identified by `label_id` on
    `board_id` (R9.11).

    Resolves the Label against `board_id` first (`LabelNotFoundException`
    if missing/mismatched, R9.9, R12.2), then requires `current_user` to
    hold at least the `member` Role (R9.8). `name`/`color` validity is
    already enforced by `UpdateLabelSchema` (R9.12).
    """
    label = _get_label_or_404(board_id, label_id)
    require_role(current_user, board_id, "member")

    label.name = data["name"]
    label.color = data["color"]
    db.session.commit()
    return label


def delete_label(board_id, label_id, current_user):
    """Deletes the Label identified by `label_id` on `board_id` (R9.3).

    Resolves the Label against `board_id` first (`LabelNotFoundException`
    if missing/mismatched, R9.9, R12.2), then requires `current_user` to
    hold at least the `member` Role (R9.8). Deleting the Label cascades
    to its Card associations via the FK `ON DELETE CASCADE` defined on
    `card_labels` (R9.3).
    """
    label = _get_label_or_404(board_id, label_id)
    require_role(current_user, board_id, "member")

    db.session.delete(label)
    db.session.commit()


def assign_label(board_id, card_id, data, current_user):
    """Assigns the Label identified by `data["label_id"]` to the Card
    identified by `card_id` on `board_id` (R9.4).

    Resolves the Card against `board_id` first (`CardNotFoundException`
    if missing/mismatched, R12.2 — the route has no `column_id` path
    segment). Resolves `data["label_id"]` as a bare Label lookup (not
    scoped to `board_id`): a Label id that does not exist anywhere raises
    `LabelNotFoundException` (R9.9), while one that exists but belongs to
    a different Board raises `CrossBoardReferenceException` (R9.5).

    Requires `current_user` to hold at least the `member` Role (R9.8).
    Idempotent: if the Card and Label are already associated, leaves the
    existing association unchanged and returns it without error, rather
    than creating a duplicate (R9.4).
    """
    card = _get_card_by_board_or_404(board_id, card_id)

    label_id = data["label_id"]
    label = Label.query.filter_by(id=label_id).first()
    if label is None:
        raise LabelNotFoundException()
    if label.board_id != board_id:
        raise CrossBoardReferenceException()

    require_role(current_user, board_id, "member")

    card_label = CardLabel.query.filter_by(card_id=card.id, label_id=label.id).first()
    if card_label is not None:
        return card_label

    card_label = CardLabel(card_id=card.id, label_id=label.id)
    db.session.add(card_label)
    db.session.commit()
    return card_label


def remove_label_assignment(board_id, card_id, label_id, current_user):
    """Removes the association between the Card identified by `card_id`
    and the Label identified by `label_id` on `board_id` (R9.6).

    Resolves the Card, then the Label, against `board_id` first
    (`CardNotFoundException`/`LabelNotFoundException` if missing/
    mismatched, R9.9, R12.2), then requires `current_user` to hold at
    least the `member` Role (R9.8). Raises
    `LabelAssignmentNotFoundException` if no association between the Card
    and Label exists (R9.7); otherwise deletes the association without
    deleting the Label itself.
    """
    card = _get_card_by_board_or_404(board_id, card_id)
    label = _get_label_or_404(board_id, label_id)
    require_role(current_user, board_id, "member")

    card_label = CardLabel.query.filter_by(card_id=card.id, label_id=label.id).first()
    if card_label is None:
        raise LabelAssignmentNotFoundException()

    db.session.delete(card_label)
    db.session.commit()
