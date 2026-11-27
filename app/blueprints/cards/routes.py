"""Routes for the `cards` blueprint (Card_Service).

All routes are protected (`@token_required`), per backend.md Section
4: only `POST /api/auth/register` and `POST /api/auth/login` are exempt.
See design.md "`cards` blueprint — Card_Service" and "My Tasks Listing
(Requirement 22)", and requirements.md Requirement 7 (Card Management),
Requirement 8 (Card Move and Reorder), and Requirement 22 (My Tasks
Listing).

Two `Blueprint` objects live in this module: `cards_bp` (registered at
`url_prefix="/api/boards"`) resolves to `/api/boards/<board_id>/columns/
<column_id>/cards...` and `/api/boards/<board_id>/cards/<card_id>/move`;
`my_cards_bp` (registered at `url_prefix="/api/cards"`) resolves to
`/api/cards/mine` — a cross-Board query with no single Board/Column to
nest under, the same one-feature-directory-two-Blueprint-objects pattern
`profile_bp` uses inside `users/`.
"""

from flask import Blueprint, g, request

from app.blueprints.cards import service as card_service
from app.blueprints.cards.schema import (
    CardResponseSchema,
    CreateCardSchema,
    MoveCardSchema,
    MyTaskCardSchema,
    UpdateCardSchema,
)
from app.extensions import token_required
from app.responses import success_response

cards_bp = Blueprint("cards", __name__)
my_cards_bp = Blueprint("my_cards", __name__)

create_card_schema = CreateCardSchema()
update_card_schema = UpdateCardSchema()
move_card_schema = MoveCardSchema()
card_response_schema = CardResponseSchema()
my_task_card_response_schema = MyTaskCardSchema(many=True)


@cards_bp.post("/<uuid:board_id>/columns/<uuid:column_id>/cards")
@token_required
def create_card(board_id, column_id):
    """Create a Card in a Column.
    ---
    post:
      summary: Create a Card
      tags: [Cards]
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
            schema: CreateCardSchema
      responses:
        201:
          description: Card created
          content:
            application/json:
              schema: CardResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Column not found
    """
    data = create_card_schema.load(request.get_json())
    card = card_service.create_card(board_id, column_id, data, g.current_user)
    return success_response(card_response_schema.dump(card), status=201)


@cards_bp.get("/<uuid:board_id>/columns/<uuid:column_id>/cards/<uuid:card_id>")
@token_required
def get_card(board_id, column_id, card_id):
    """Get a Card's detail.
    ---
    get:
      summary: Get Card detail
      tags: [Cards]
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
        - name: card_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        200:
          description: Card detail
          content:
            application/json:
              schema: CardResponseSchema
        401:
          description: Authentication required
        403:
          description: Not a member of this board
        404:
          description: Card not found
    """
    card = card_service.get_card(board_id, column_id, card_id, g.current_user)
    return success_response(card_response_schema.dump(card))


@cards_bp.patch("/<uuid:board_id>/columns/<uuid:column_id>/cards/<uuid:card_id>")
@token_required
def update_card(board_id, column_id, card_id):
    """Update a Card's title, description, and/or due date.
    ---
    patch:
      summary: Update a Card
      tags: [Cards]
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
        - name: card_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      requestBody:
        required: true
        content:
          application/json:
            schema: UpdateCardSchema
      responses:
        200:
          description: Card updated
          content:
            application/json:
              schema: CardResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Card not found
    """
    data = update_card_schema.load(request.get_json())
    card = card_service.update_card(board_id, column_id, card_id, data, g.current_user)
    return success_response(card_response_schema.dump(card))


@cards_bp.delete("/<uuid:board_id>/columns/<uuid:column_id>/cards/<uuid:card_id>")
@token_required
def delete_card(board_id, column_id, card_id):
    """Delete a Card and its descendants.
    ---
    delete:
      summary: Delete a Card
      tags: [Cards]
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
        - name: card_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        204:
          description: Card deleted
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Card not found
    """
    card_service.delete_card(board_id, column_id, card_id, g.current_user)
    return "", 204


@cards_bp.patch("/<uuid:board_id>/cards/<uuid:card_id>/move")
@token_required
def move_card(board_id, card_id):
    """Move a Card to a target Column and position.
    ---
    patch:
      summary: Move a Card
      tags: [Cards]
      security:
        - bearerAuth: []
      parameters:
        - name: board_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
        - name: card_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      requestBody:
        required: true
        content:
          application/json:
            schema: MoveCardSchema
      responses:
        200:
          description: Card moved
          content:
            application/json:
              schema: CardResponseSchema
        400:
          description: Validation error, or target Column not on this Board
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Card or target Column not found
        409:
          description: Version mismatch (stale position)
    """
    data = move_card_schema.load(request.get_json())
    card = card_service.move_card(board_id, card_id, data, g.current_user)
    return success_response(card_response_schema.dump(card))


@my_cards_bp.get("/mine")
@token_required
def list_my_cards():
    """List every Card assigned to me, across every Board.
    ---
    get:
      summary: List my assigned Cards ("My Tasks")
      tags: [Cards]
      security:
        - bearerAuth: []
      responses:
        200:
          description: Cards assigned to the requesting User, ordered by due_date ascending (nulls last)
          content:
            application/json:
              schema:
                type: array
                items: MyTaskCardSchema
        401:
          description: Authentication required
    """
    cards = card_service.list_my_cards(g.current_user)
    return success_response(my_task_card_response_schema.dump(cards))
