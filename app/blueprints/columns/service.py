"""Business logic for the `columns` blueprint (Column_Service).

See design.md "`columns` blueprint — Column_Service" and requirements.md
Requirements 5 (Column Management) and 6 (Column Reordering).

Per R12.2 ("not-found before authorization"), `rename_column` and
`delete_column` resolve the target Column against the path's `board_id`
first — raising `ColumnNotFoundException` on a missing/mismatched id —
before checking the caller's role. `create_column` has no existing
Column to resolve, so it checks the role directly.
"""

from decimal import Decimal

from marshmallow import ValidationError
from sqlalchemy import func

from app.authorization import require_role
from app.exceptions import ColumnNotFoundException, StalePositionException
from app.extensions import db
from app.models.column import BoardColumn


def _get_column_or_404(board_id, column_id):
    """Loads the Column by `column_id` scoped to `board_id`.

    Raises `ColumnNotFoundException` if it doesn't exist, or belongs to
    a different Board (R5.5, R12.2).
    """
    column = BoardColumn.query.filter_by(id=column_id, board_id=board_id).first()
    if column is None:
        raise ColumnNotFoundException()
    return column


def create_column(board_id, data, current_user):
    """Creates a Column on `board_id`, appended after its existing Columns.

    Requires `current_user` to hold at least `member` on `board_id`
    (R5.4). The new Column's `position` is one greater than the current
    max, or `0` if the Board has no Columns yet (R5.1).
    """
    require_role(current_user, board_id, "member")

    max_position = db.session.query(func.max(BoardColumn.position)).filter_by(
        board_id=board_id
    ).scalar()
    next_position = Decimal(0) if max_position is None else max_position + 1

    column = BoardColumn(
        board_id=board_id,
        name=data["name"],
        position=next_position,
        created_by=current_user.id,
    )
    db.session.add(column)
    db.session.commit()
    return column


def rename_column(board_id, column_id, data, current_user):
    """Renames the Column identified by `column_id` on `board_id` (R5.2).

    Resolves the Column before authorization (R5.5, R12.2); requires at
    least `member` (R5.4).
    """
    column = _get_column_or_404(board_id, column_id)
    require_role(current_user, board_id, "member")

    column.name = data["name"]
    column.updated_by = current_user.id
    db.session.commit()
    return column


def delete_column(board_id, column_id, current_user):
    """Deletes the Column identified by `column_id` on `board_id` (R5.3).

    Resolves the Column before authorization (R5.5, R12.2); requires at
    least `member` (R5.4). Deleting cascades to the Column's Cards, and
    each Card's Comments, Attachments, and Label associations, via FK
    `ON DELETE CASCADE`.
    """
    column = _get_column_or_404(board_id, column_id)
    require_role(current_user, board_id, "member")

    db.session.delete(column)
    db.session.commit()


def reorder_column(board_id, column_id, data, current_user):
    """Moves the Column identified by `column_id` to `data["target_position"]`
    among `board_id`'s ordered Columns (R6.1).

    Resolves the Column before authorization (R5.5, R12.2); requires at
    least `member` (R6.4).

    Locks every Column on the Board (`SELECT ... FOR UPDATE`, ordered by
    `position`) before validating `target_position` against the current
    Column count (R6.5) and re-checking `data["version"]` against the
    Column's stored `version` (R6.3) — locking first means both checks
    run against a consistent snapshot rather than a count/version read
    taken before the lock. Raises `ValidationError` or
    `StalePositionException` without writing anything on either failure.

    Computes the new `position` as the midpoint of the Columns that will
    flank the move (see `_compute_reordered_position`), then updates and
    commits the moved Column's `position`/`version` in one transaction
    (R6.2).
    """
    column = _get_column_or_404(board_id, column_id)
    require_role(current_user, board_id, "member")

    # Lock every Column so a concurrent reorder can't change the Board's
    # order while this one is being computed/applied.
    columns = (
        BoardColumn.query.filter_by(board_id=board_id)
        .order_by(BoardColumn.position)
        .with_for_update()
        .all()
    )

    target_position = data["target_position"]
    max_position = len(columns) - 1
    if not (0 <= target_position <= max_position):
        raise ValidationError(
            {
                "target_position": [
                    f"Must be between 0 and {max_position}, inclusive."
                ]
            }
        )

    if column.version != data["version"]:
        raise StalePositionException()

    siblings = [c for c in columns if c.id != column.id]
    column.position = _compute_reordered_position(siblings, target_position)
    column.version += 1
    column.updated_by = current_user.id
    db.session.commit()
    return column


def _compute_reordered_position(siblings, target_position):
    """Computes the `position` for a Column moving to `target_position`,
    given `siblings` (every other Column on its Board, ordered by
    `position`).

    Takes the midpoint of the two Columns that will flank the move. At
    either end (no flanking Column on that side), falls back to a +/-1
    gap from the one remaining neighbor.

    `position` is constrained non-negative
    (`ck_columns_position_non_negative`), so inserting before a neighbor
    already at `position == 0` can't use `position - 1`. Instead, that
    neighbor is shifted up — to the midpoint with its own next sibling,
    or by a full step if it has none — freeing its old position for the
    moved Column. Its `version` is bumped too, since its `position` just
    changed: a client holding the stale version must not be able to
    overwrite it undetected.
    """
    if not siblings:
        return Decimal(0)

    if target_position == 0:
        after = siblings[0]
        if after.position > 0:
            return after.position / 2

        vacated_position = after.position
        next_after = siblings[1] if len(siblings) > 1 else None
        after.position = (
            (after.position + next_after.position) / 2
            if next_after is not None
            else after.position + 1
        )
        after.version += 1
        return vacated_position

    if target_position >= len(siblings):
        return siblings[-1].position + 1

    before = siblings[target_position - 1]
    after = siblings[target_position]
    return (before.position + after.position) / 2
