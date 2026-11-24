"""Routes for the `columns` blueprint (Column_Service).

All four routes are protected (`@token_required`), per backend.md Section
4: only `POST /api/auth/register` and `POST /api/auth/login` are exempt.
See design.md "`columns` blueprint — Column_Service" and requirements.md
Requirement 5 (Column Management) and Requirement 6 (Column Reordering).

Registered on the app factory under the `/api/boards` prefix (Task 11.4),
so these routes resolve to `/api/boards/<board_id>/columns...`.
"""

from flask import Blueprint, g, request

from app.blueprints.columns import service as column_service
from app.blueprints.columns.schema import (
    ColumnResponseSchema,
    CreateColumnSchema,
    RenameColumnSchema,
    ReorderColumnSchema,
)
from app.extensions import token_required
from app.responses import success_response

columns_bp = Blueprint("columns", __name__)

create_column_schema = CreateColumnSchema()
rename_column_schema = RenameColumnSchema()
reorder_column_schema = ReorderColumnSchema()
column_response_schema = ColumnResponseSchema()


@columns_bp.post("/<uuid:board_id>/columns")
@token_required
def create_column(board_id):
    """Create a Column on a Board.
    ---
    post:
      summary: Create a Column
      tags: [Columns]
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
            schema: CreateColumnSchema
      responses:
        201:
          description: Column created
          content:
            application/json:
              schema: ColumnResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
    """
    data = create_column_schema.load(request.get_json())
    column = column_service.create_column(board_id, data, g.current_user)
    return success_response(column_response_schema.dump(column), status=201)


@columns_bp.patch("/<uuid:board_id>/columns/<uuid:column_id>")
@token_required
def rename_column(board_id, column_id):
    """Rename a Column.
    ---
    patch:
      summary: Rename a Column
      tags: [Columns]
      security:
        - bearerAuth: []
      parameters:
        - name: board_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
        - name: column_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      requestBody:
        required: true
        content:
          application/json:
            schema: RenameColumnSchema
      responses:
        200:
          description: Column renamed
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
    data = rename_column_schema.load(request.get_json())
    column = column_service.rename_column(board_id, column_id, data, g.current_user)
    return success_response(column_response_schema.dump(column))


@columns_bp.delete("/<uuid:board_id>/columns/<uuid:column_id>")
@token_required
def delete_column(board_id, column_id):
    """Delete a Column and its descendant Cards.
    ---
    delete:
      summary: Delete a Column
      tags: [Columns]
      security:
        - bearerAuth: []
      parameters:
        - name: board_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
        - name: column_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        204:
          description: Column deleted
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Column not found
    """
    column_service.delete_column(board_id, column_id, g.current_user)
    return "", 204


@columns_bp.patch("/<uuid:board_id>/columns/<uuid:column_id>/position")
@token_required
def reorder_column(board_id, column_id):
    """Move a Column to a target position within its Board.
    ---
    patch:
      summary: Reorder a Column
      tags: [Columns]
      security:
        - bearerAuth: []
      parameters:
        - name: board_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
        - name: column_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      requestBody:
        required: true
        content:
          application/json:
            schema: ReorderColumnSchema
      responses:
        200:
          description: Column reordered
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
        409:
          description: Version mismatch (stale position)
    """
    data = reorder_column_schema.load(request.get_json())
    column = column_service.reorder_column(board_id, column_id, data, g.current_user)
    return success_response(column_response_schema.dump(column))
