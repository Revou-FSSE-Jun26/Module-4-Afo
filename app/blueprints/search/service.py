"""search_service: cross-Board text search (Search_Service).

See design.md "`search` blueprint — Search_Service (Requirement 18)" and
requirements.md Requirement 18 (Global Search).

Unlike every other blueprint, this service has no single owning resource
to derive a Board from and check `require_role` against first — it is
itself the authorization boundary (R18.5). Every one of the four queries
below filters by `board_id IN member_board_ids` (directly for Board/
Column, via a join through `columns` for Card/Comment) *before* the
`ilike` text match runs, so a row from a Board the requesting User has
no BoardMembership on is never fetched in the first place.
"""

from app.extensions import db
from app.models.board import Board
from app.models.board_membership import BoardMembership
from app.models.card import Card
from app.models.column import BoardColumn
from app.models.comment import Comment

_MAX_RESULTS_PER_TYPE = 20
_SNIPPET_RADIUS = 100


def _ilike_pattern(query: str) -> str:
    """Escapes `%`/`_`/`\\` so the query is matched literally, not as a
    LIKE wildcard pattern, then wraps it for a substring match."""
    escaped = query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def _snippet(body: str, query: str) -> str:
    """Truncates `body` to roughly 200 characters centered on the first
    occurrence of `query` (case-insensitive), per R18.4."""
    lowered = body.lower()
    idx = lowered.find(query.lower())
    if idx == -1:
        start, end = 0, min(len(body), 2 * _SNIPPET_RADIUS)
    else:
        start = max(0, idx - _SNIPPET_RADIUS)
        end = min(len(body), idx + len(query) + _SNIPPET_RADIUS)
    snippet = body[start:end]
    if start > 0:
        snippet = "…" + snippet
    if end < len(body):
        snippet = snippet + "…"
    return snippet


def search(current_user, query: str) -> dict:
    """Search Boards/Columns/Cards/Comments visible to `current_user`
    (R18.1-R18.6, R18.8, R18.9).

    Returns a dict already shaped for `SearchResultSchema.dump(...)`:
    `{"boards": [...], "columns": [...], "cards": [...], "comments": [...]}`,
    each list capped at `_MAX_RESULTS_PER_TYPE` and ordered newest first.
    """
    pattern = _ilike_pattern(query)
    member_board_ids = db.session.query(BoardMembership.board_id).filter(
        BoardMembership.user_id == current_user.id
    )

    boards = (
        Board.query.filter(
            Board.id.in_(member_board_ids), Board.name.ilike(pattern, escape="\\")
        )
        .order_by(Board.created_at.desc())
        .limit(_MAX_RESULTS_PER_TYPE)
        .all()
    )
    board_results = [{"id": b.id, "name": b.name} for b in boards]

    columns = (
        db.session.query(
            BoardColumn.id,
            BoardColumn.name,
            Board.id.label("board_id"),
            Board.name.label("board_name"),
        )
        .join(Board, Board.id == BoardColumn.board_id)
        .filter(
            BoardColumn.board_id.in_(member_board_ids),
            BoardColumn.name.ilike(pattern, escape="\\"),
        )
        .order_by(BoardColumn.created_at.desc())
        .limit(_MAX_RESULTS_PER_TYPE)
        .all()
    )
    column_results = [
        {
            "id": row.id,
            "name": row.name,
            "board_id": row.board_id,
            "board_name": row.board_name,
        }
        for row in columns
    ]

    cards = (
        db.session.query(
            Card.id,
            Card.title,
            BoardColumn.id.label("column_id"),
            BoardColumn.name.label("column_name"),
            Board.id.label("board_id"),
            Board.name.label("board_name"),
        )
        .join(BoardColumn, BoardColumn.id == Card.column_id)
        .join(Board, Board.id == BoardColumn.board_id)
        .filter(
            BoardColumn.board_id.in_(member_board_ids),
            Card.title.ilike(pattern, escape="\\"),
        )
        .order_by(Card.created_at.desc())
        .limit(_MAX_RESULTS_PER_TYPE)
        .all()
    )
    card_results = [
        {
            "id": row.id,
            "title": row.title,
            "column_id": row.column_id,
            "column_name": row.column_name,
            "board_id": row.board_id,
            "board_name": row.board_name,
        }
        for row in cards
    ]

    comments = (
        db.session.query(
            Comment.id,
            Comment.body,
            Card.id.label("card_id"),
            Card.title.label("card_title"),
            BoardColumn.id.label("column_id"),
            BoardColumn.name.label("column_name"),
            Board.id.label("board_id"),
            Board.name.label("board_name"),
        )
        .join(Card, Card.id == Comment.card_id)
        .join(BoardColumn, BoardColumn.id == Card.column_id)
        .join(Board, Board.id == BoardColumn.board_id)
        .filter(
            BoardColumn.board_id.in_(member_board_ids),
            Comment.body.ilike(pattern, escape="\\"),
        )
        .order_by(Comment.created_at.desc())
        .limit(_MAX_RESULTS_PER_TYPE)
        .all()
    )
    comment_results = [
        {
            "id": row.id,
            "snippet": _snippet(row.body, query),
            "card_id": row.card_id,
            "card_title": row.card_title,
            "column_id": row.column_id,
            "column_name": row.column_name,
            "board_id": row.board_id,
            "board_name": row.board_name,
        }
        for row in comments
    ]

    return {
        "boards": board_results,
        "columns": column_results,
        "cards": card_results,
        "comments": comment_results,
    }
