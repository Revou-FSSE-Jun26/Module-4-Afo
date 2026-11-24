"""Routes for the `boards` blueprint (Board_Service).

All five routes are protected (`@token_required`), per backend.md Section 4:
only `POST /api/auth/register` and `POST /api/auth/login` are exempt. See
design.md "`boards` blueprint — Board_Service" and requirements.md
Requirement 3 (Board Management).
"""

from flask import Blueprint, g, request

from app.blueprints.boards import service as board_service
from app.blueprints.boards.schema import (
    BoardDetailResponseSchema,
    BoardResponseSchema,
    CreateBoardSchema,
    UpdateBoardSchema,
)
from app.extensions import token_required
from app.responses import success_response

boards_bp = Blueprint("boards", __name__)

create_board_schema = CreateBoardSchema()
update_board_schema = UpdateBoardSchema()
board_response_schema = BoardResponseSchema()
board_list_response_schema = BoardResponseSchema(many=True)
board_detail_response_schema = BoardDetailResponseSchema()


@boards_bp.post("")
@token_required
def create_board():
    """Create a Board.
    ---
    post:
      summary: Create a Board
      tags: [Boards]
      security:
        - bearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema: CreateBoardSchema
      responses:
        201:
          description: Board created
          content:
            application/json:
              schema: BoardResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
    """
    data = create_board_schema.load(request.get_json())
    board = board_service.create_board(data, g.current_user)
    return success_response(board_response_schema.dump(board), status=201)


@boards_bp.get("")
@token_required
def list_boards():
    """List the Boards the current User has membership on.
    ---
    get:
      summary: List Boards the current User is a member of
      tags: [Boards]
      security:
        - bearerAuth: []
      responses:
        200:
          description: List of Boards
          content:
            application/json:
              schema:
                type: array
                items: BoardResponseSchema
        401:
          description: Authentication required
    """
    boards = board_service.list_boards(g.current_user)
    return success_response(board_list_response_schema.dump(boards))


@boards_bp.get("/<uuid:board_id>")
@token_required
def get_board(board_id):
    """Get a Board's detail, including its Columns and Cards.
    ---
    get:
      summary: Get Board detail
      tags: [Boards]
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
          description: Board detail
          content:
            application/json:
              schema: BoardDetailResponseSchema
        401:
          description: Authentication required
        403:
          description: Not a member of this board
        404:
          description: Board not found
    """
    board = board_service.get_board(board_id, g.current_user)
    return success_response(board_detail_response_schema.dump(board))


@boards_bp.patch("/<uuid:board_id>")
@token_required
def update_board(board_id):
    """Rename a Board.
    ---
    patch:
      summary: Rename a Board
      tags: [Boards]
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
            schema: UpdateBoardSchema
      responses:
        200:
          description: Board renamed
          content:
            application/json:
              schema: BoardResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        403:
          description: Insufficient role (owner required)
        404:
          description: Board not found
    """
    data = update_board_schema.load(request.get_json())
    board = board_service.update_board(board_id, data, g.current_user)
    return success_response(board_response_schema.dump(board))


@boards_bp.delete("/<uuid:board_id>")
@token_required
def delete_board(board_id):
    """Delete a Board and all of its descendants.
    ---
    delete:
      summary: Delete a Board
      tags: [Boards]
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
          description: Board deleted
        401:
          description: Authentication required
        403:
          description: Insufficient role (owner required)
        404:
          description: Board not found
    """
    board_service.delete_board(board_id, g.current_user)
    return "", 204
