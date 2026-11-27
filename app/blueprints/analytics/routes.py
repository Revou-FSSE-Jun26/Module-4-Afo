"""Routes for the `analytics` blueprint (Analytics_Service).

All three routes are protected (`@token_required`), per backend.md Section
4. See design.md "`analytics` blueprint — Analytics_Service (Requirement
20)" and requirements.md Requirement 20 (Board Analytics).

Registered on the app factory under the `/api/boards` prefix, so these
routes resolve to `/api/boards/<board_id>/analytics` and
`/api/boards/<board_id>/done-column`.
"""

from flask import Blueprint, g, request

from app.blueprints.analytics import service as analytics_service
from app.blueprints.analytics.schema import BoardAnalyticsResponseSchema, SetDoneColumnSchema
from app.blueprints.columns.schema import ColumnResponseSchema
from app.extensions import token_required
from app.responses import success_response

analytics_bp = Blueprint("analytics", __name__)

set_done_column_schema = SetDoneColumnSchema()
board_analytics_response_schema = BoardAnalyticsResponseSchema()
column_response_schema = ColumnResponseSchema()


@analytics_bp.get("/<uuid:board_id>/analytics")
@token_required
def get_board_analytics(board_id):
    """Get a Board's analytics.
    ---
    get:
      summary: Get a Board's analytics
      tags: [Analytics]
      security:
        - bearerAuth: []
      parameters:
        - name: board_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        200:
          description: Per-Column Card counts, Cards completed this week, and per-member activity
          content:
            application/json:
              schema: BoardAnalyticsResponseSchema
        401:
          description: Authentication required
        403:
          description: Not a member of this board
        404:
          description: Board not found
    """
    analytics = analytics_service.get_board_analytics(board_id, g.current_user)
    return success_response(board_analytics_response_schema.dump(analytics))


@analytics_bp.patch("/<uuid:board_id>/done-column")
@token_required
def set_done_column(board_id):
    """Designate a Column as the Board's Done_Column.
    ---
    patch:
      summary: Designate a Column as the Board's Done_Column
      tags: [Analytics]
      security:
        - bearerAuth: []
      parameters:
        - name: board_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      requestBody:
        required: true
        content:
          application/json:
            schema: SetDoneColumnSchema
      responses:
        200:
          description: Done_Column designated; any previous holder is cleared
          content:
            application/json:
              schema: ColumnResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Column not found
    """
    data = set_done_column_schema.load(request.get_json())
    column = analytics_service.set_done_column(board_id, data["column_id"], g.current_user)
    return success_response(column_response_schema.dump(column))


@analytics_bp.delete("/<uuid:board_id>/done-column")
@token_required
def clear_done_column(board_id):
    """Clear the Board's Done_Column designation.
    ---
    delete:
      summary: Clear the Board's Done_Column designation
      tags: [Analytics]
      security:
        - bearerAuth: []
      parameters:
        - name: board_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        204:
          description: Done_Column designation cleared (a no-op if the Board had none)
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Board not found
    """
    analytics_service.clear_done_column(board_id, g.current_user)
    return "", 204
