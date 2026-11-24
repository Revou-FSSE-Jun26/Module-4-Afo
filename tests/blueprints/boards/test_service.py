"""Unit tests for `app/blueprints/boards/service.py` (Board_Service).

Exercises the service functions directly against the test database (per
the `session` fixture in `conftest.py`), rather than through HTTP, since
the `boards` routes (Task 8.3) aren't implemented yet.

See tasks.md Task 8.2 and requirements.md Requirement 3 (Board Management).
"""

from datetime import datetime, timedelta, timezone

import pytest
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from app.blueprints.boards import service as board_service
from app.blueprints.boards.schema import BoardDetailResponseSchema
from app.blueprints.cards import service as card_service
from app.exceptions import (
    BoardNotFoundException,
    InsufficientRoleException,
    NotBoardMemberException,
)
from app.extensions import db
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.card import Card
from app.models.card_label import CardLabel
from app.models.column import BoardColumn
from app.models.comment import Comment
from app.models.label import Label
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


def test_create_board_creates_owner_membership(session):
    user = _make_user(session)

    board = board_service.create_board({"name": "My Board"}, user)

    assert board.id is not None
    assert board.name == "My Board"
    assert board.created_by == user.id

    membership = BoardMembership.query.filter_by(
        board_id=board.id, user_id=user.id
    ).first()
    assert membership is not None
    assert membership.role == "owner"


def test_list_boards_returns_only_member_boards(session):
    user = _make_user(session)
    other_user = _make_user(session)

    own_board = board_service.create_board({"name": "Mine"}, user)
    board_service.create_board({"name": "Someone else's"}, other_user)

    boards = board_service.list_boards(user)

    assert [board.id for board in boards] == [own_board.id]


def test_list_boards_empty_when_no_membership(session):
    user = _make_user(session)

    assert board_service.list_boards(user) == []


def test_get_board_returns_columns_and_cards_ordered_by_position(session):
    user = _make_user(session)
    board = _make_board_with_membership(session, user)

    col_b = BoardColumn(
        board_id=board.id, name="Second", position=2, created_by=user.id
    )
    col_a = BoardColumn(
        board_id=board.id, name="First", position=1, created_by=user.id
    )
    session.add_all([col_b, col_a])
    session.flush()

    card_2 = Card(
        column_id=col_a.id, title="Second card", position=2, created_by=user.id
    )
    card_1 = Card(
        column_id=col_a.id, title="First card", position=1, created_by=user.id
    )
    session.add_all([card_2, card_1])
    session.flush()

    result = board_service.get_board(board.id, user)

    assert [c.id for c in result.columns] == [col_a.id, col_b.id]
    assert [c.id for c in result.columns[0].cards] == [card_1.id, card_2.id]
    assert result.columns[1].cards == []

    # Task 4 (`board-detail-nested-fields`): the enriched shape's new
    # fields are present alongside the still-unchanged ordering/values
    # this test already asserted above.
    dumped = BoardDetailResponseSchema().dump(result)
    dumped_col_a, dumped_col_b = dumped["columns"]
    assert dumped_col_a["version"] == col_a.version
    assert dumped_col_b["version"] == col_b.version

    dumped_card_1, dumped_card_2 = dumped_col_a["cards"]
    for dumped_card in (dumped_card_1, dumped_card_2):
        assert "version" in dumped_card
        assert "is_stale" in dumped_card
        assert "days_in_column" in dumped_card
        assert dumped_card["label_ids"] == []
        assert dumped_card["comment_count"] == 0


def test_get_board_detail_includes_version_staleness_label_and_comment_fields(
    session,
):
    """Bug condition exploration test for `board-detail-nested-fields`.

    **Property 1 (design.md): Bug Condition - Nested Column/Card Fields
    Present and Correct.** Scoped to one Column with a known non-default
    `version` containing one Card with a known stale `column_entered_at`,
    two assigned Labels, and three Comments, covering every field the fix
    must add in one deterministic case.

    EXPECTED TO FAIL on unfixed code: `ColumnSummarySchema` and
    `CardSummarySchema` (`app/blueprints/boards/schema.py`) don't declare
    `version` (Columns) or `version`/`is_stale`/`days_in_column`/
    `label_ids`/`comment_count` (Cards) as output fields, and
    `board_service.get_board` never computes the Card ones, so the keys
    asserted below are absent from the dumped dict.
    """
    user = _make_user(session)
    board = _make_board_with_membership(session, user)

    column = BoardColumn(
        board_id=board.id,
        name="In Progress",
        position=1,
        version=3,
        created_by=user.id,
    )
    session.add(column)
    session.flush()

    # 200 hours ago: elapsed_hours (200) >= STALE_THRESHOLD_HOURS (120), so
    # this Card is stale, with days_in_column == 200 / 24 floored to "8.33".
    stale_entered_at = datetime.now(timezone.utc) - timedelta(hours=200)
    card = Card(
        column_id=column.id,
        title="Stale card",
        position=1,
        column_entered_at=stale_entered_at,
        created_by=user.id,
    )
    session.add(card)
    session.flush()

    label_one = Label(board_id=board.id, name="Bug", color="red")
    label_two = Label(board_id=board.id, name="Urgent", color="orange")
    session.add_all([label_one, label_two])
    session.flush()
    session.add_all(
        [
            CardLabel(card_id=card.id, label_id=label_one.id),
            CardLabel(card_id=card.id, label_id=label_two.id),
        ]
    )
    session.add_all(
        [
            Comment(card_id=card.id, author_id=user.id, body=f"Comment {i}")
            for i in range(3)
        ]
    )
    session.flush()

    result = board_service.get_board(board.id, user)
    dumped = BoardDetailResponseSchema().dump(result)

    # Independently compute the expected values the same way
    # `card_service.get_card`/`card_service.compute_staleness` compute them.
    expected_is_stale, expected_days_in_column = card_service.compute_staleness(
        stale_entered_at, datetime.now(timezone.utc)
    )
    expected_label_ids = sorted(
        str(row.label_id) for row in CardLabel.query.filter_by(card_id=card.id).all()
    )
    expected_comment_count = Comment.query.filter_by(card_id=card.id).count()

    dumped_column = dumped["columns"][0]
    assert dumped_column["version"] == column.version

    dumped_card = dumped_column["cards"][0]
    assert dumped_card["version"] == card.version
    assert dumped_card["is_stale"] == expected_is_stale
    assert dumped_card["days_in_column"] == str(expected_days_in_column)
    assert sorted(dumped_card["label_ids"]) == expected_label_ids
    assert dumped_card["comment_count"] == expected_comment_count


@settings(
    max_examples=100,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
    deadline=None,
)
@given(columns_cards=st.lists(st.integers(min_value=0, max_value=4), max_size=6), data=st.data())
def test_get_board_preserves_ordering_and_existing_field_values(session, columns_cards, data):
    """Preservation property test for `board-detail-nested-fields`.

    **Property 2 (design.md): Preservation - Unaffected Fields, Ordering,
    and Other Endpoints** (ordering + existing-field-value facet). Written
    BEFORE the fix per the observation-first methodology: `columns_cards`
    (one random Card count per Column, 0-4 Columns) and each Column's/
    Card's creation order are randomized independently of their logical
    `position` (via `data.draw(st.permutations(...))`), so this can only
    pass if `board_service.get_board` genuinely orders by `.position`
    rather than insertion/PK order.

    Run on UNFIXED code: PASSES — confirms the baseline ordering/value
    behavior this bugfix must not disturb. Re-run after the fix (Task
    3.5): must still PASS with no changes to this test.
    """
    user = _make_user(session)
    board = _make_board_with_membership(session, user)

    num_columns = len(columns_cards)
    creation_order = data.draw(st.permutations(range(num_columns)))

    columns_by_index = {}
    for col_index in creation_order:
        column = BoardColumn(
            board_id=board.id,
            name=f"Column {col_index}",
            position=col_index,
            created_by=user.id,
        )
        session.add(column)
        session.flush()
        columns_by_index[col_index] = column

    expected_cards_by_column_index = {}
    for col_index, num_cards in enumerate(columns_cards):
        column = columns_by_index[col_index]
        card_creation_order = data.draw(st.permutations(range(num_cards)))
        cards_by_card_index = {}
        for card_index in card_creation_order:
            card = Card(
                column_id=column.id,
                title=f"Card {col_index}-{card_index}",
                position=card_index,
                created_by=user.id,
            )
            session.add(card)
            session.flush()
            cards_by_card_index[card_index] = card
        expected_cards_by_column_index[col_index] = [
            cards_by_card_index[i].id for i in range(num_cards)
        ]

    result = board_service.get_board(board.id, user)

    assert [c.id for c in result.columns] == [
        columns_by_index[i].id for i in range(num_columns)
    ]
    for i, column in enumerate(result.columns):
        assert column.name == f"Column {i}"
        assert column.position == i
        assert [c.id for c in column.cards] == expected_cards_by_column_index[i]
        for j, card in enumerate(column.cards):
            assert card.title == f"Card {i}-{j}"
            assert card.position == j


def test_get_board_raises_not_found_for_missing_board(session):
    user = _make_user(session)

    with pytest.raises(BoardNotFoundException):
        board_service.get_board("00000000-0000-0000-0000-000000000000", user)


def test_get_board_raises_forbidden_for_non_member(session):
    owner = _make_user(session)
    outsider = _make_user(session)
    board = _make_board_with_membership(session, owner)

    with pytest.raises(NotBoardMemberException):
        board_service.get_board(board.id, outsider)


def test_update_board_as_owner_updates_name(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)

    updated = board_service.update_board(board.id, {"name": "Renamed"}, owner)

    assert updated.name == "Renamed"
    assert db.session.get(Board, board.id).name == "Renamed"


@pytest.mark.parametrize("role", ["member", "viewer"])
def test_update_board_rejects_non_owner(session, role):
    owner = _make_user(session)
    non_owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    session.add(BoardMembership(board_id=board.id, user_id=non_owner.id, role=role))
    session.flush()

    with pytest.raises(InsufficientRoleException):
        board_service.update_board(board.id, {"name": "Renamed"}, non_owner)


def test_delete_board_as_owner_cascades_memberships(session):
    owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    board_id = board.id

    board_service.delete_board(board_id, owner)

    assert db.session.get(Board, board_id) is None
    assert BoardMembership.query.filter_by(board_id=board_id).first() is None


@pytest.mark.parametrize("role", ["member", "viewer"])
def test_delete_board_rejects_non_owner(session, role):
    owner = _make_user(session)
    non_owner = _make_user(session)
    board = _make_board_with_membership(session, owner)
    session.add(BoardMembership(board_id=board.id, user_id=non_owner.id, role=role))
    session.flush()

    with pytest.raises(InsufficientRoleException):
        board_service.delete_board(board.id, non_owner)

    assert db.session.get(Board, board.id) is not None
