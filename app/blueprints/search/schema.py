"""Marshmallow schemas for the `search` blueprint (Search_Service).

See design.md "`search` blueprint — Search_Service (Requirement 18)" and
requirements.md Requirement 18 (Global Search).
"""

from marshmallow import Schema, fields, pre_load, validate


class SearchQuerySchema(Schema):
    """Validates the `?q=` query string (R18.7).

    `q` is stripped of leading/trailing whitespace before length
    validation runs, so a whitespace-only value is rejected the same way
    an empty one is, and a value only over-length once whitespace is
    counted is accepted.
    """

    q = fields.String(required=True, validate=validate.Length(min=1, max=100))

    @pre_load
    def strip_query(self, data, **kwargs):
        data = dict(data)
        if isinstance(data.get("q"), str):
            data["q"] = data["q"].strip()
        return data


class BoardSearchResultSchema(Schema):
    """A matched Board: just its own id/name (R18.1)."""

    id = fields.UUID(dump_only=True)
    name = fields.String(dump_only=True)


class ColumnSearchResultSchema(Schema):
    """A matched Column, together with its Board's id/name (R18.2)."""

    id = fields.UUID(dump_only=True)
    name = fields.String(dump_only=True)
    board_id = fields.UUID(dump_only=True)
    board_name = fields.String(dump_only=True)


class CardSearchResultSchema(Schema):
    """A matched Card, together with its Column's and Board's id/name (R18.3)."""

    id = fields.UUID(dump_only=True)
    title = fields.String(dump_only=True)
    column_id = fields.UUID(dump_only=True)
    column_name = fields.String(dump_only=True)
    board_id = fields.UUID(dump_only=True)
    board_name = fields.String(dump_only=True)


class CommentSearchResultSchema(Schema):
    """A matched Comment: a text snippet plus its Card's/Column's/Board's
    id/title/name (R18.4)."""

    id = fields.UUID(dump_only=True)
    snippet = fields.String(dump_only=True)
    card_id = fields.UUID(dump_only=True)
    card_title = fields.String(dump_only=True)
    column_id = fields.UUID(dump_only=True)
    column_name = fields.String(dump_only=True)
    board_id = fields.UUID(dump_only=True)
    board_name = fields.String(dump_only=True)


class SearchResultSchema(Schema):
    """The full search response: one array per resource type.

    Validates: Requirements 18.1-18.4, 18.9
    """

    boards = fields.List(fields.Nested(BoardSearchResultSchema), dump_only=True)
    columns = fields.List(fields.Nested(ColumnSearchResultSchema), dump_only=True)
    cards = fields.List(fields.Nested(CardSearchResultSchema), dump_only=True)
    comments = fields.List(fields.Nested(CommentSearchResultSchema), dump_only=True)
