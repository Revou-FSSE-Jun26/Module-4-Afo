"""Routes for the `labels` blueprint (Label_Service).

All four routes are protected (`@token_required`), per backend.md Section
4: only `POST /api/auth/register` and `POST /api/auth/login` are exempt.
See design.md "`labels` blueprint — Label_Service" and requirements.md
Requirement 9 (Label Management and Assignment).

Registered on the app factory under the `/api/boards` prefix (Task 15.3),
so these routes resolve to `/api/boards/<board_id>/labels...` and
`/api/boards/<board_id>/cards/<card_id>/labels...`.

`assign_label` returns the `Label` now assigned to the Card (not the
`card_labels` junction row itself, which carries no Label attributes to
serialize), so the response body matches the shape of every other Label
representation in the API.
"""

from flask import Blueprint, g, request

from app.blueprints.labels import service as label_service
from app.blueprints.labels.schema import (
    AssignLabelSchema,
    CreateLabelSchema,
    LabelResponseSchema,
    UpdateLabelSchema,
)
from app.extensions import token_required
from app.models.label import Label
from app.responses import success_response

labels_bp = Blueprint("labels", __name__)

create_label_schema = CreateLabelSchema()
update_label_schema = UpdateLabelSchema()
assign_label_schema = AssignLabelSchema()
label_response_schema = LabelResponseSchema()
label_list_response_schema = LabelResponseSchema(many=True)


@labels_bp.post("/<uuid:board_id>/labels")
@token_required
def create_label(board_id):
    """Create a Label on a Board.
    ---
    post:
      summary: Create a Label
      tags: [Labels]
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
            schema: CreateLabelSchema
      responses:
        201:
          description: Label created
          content:
            application/json:
              schema: LabelResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
    """
    data = create_label_schema.load(request.get_json())
    label = label_service.create_label(board_id, data, g.current_user)
    return success_response(label_response_schema.dump(label), status=201)


@labels_bp.get("/<uuid:board_id>/labels")
@token_required
def list_labels(board_id):
    """List a Board's Labels.
    ---
    get:
      summary: List a Board's Labels
      tags: [Labels]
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
          description: The Board's Labels
          content:
            application/json:
              schema:
                type: array
                items: LabelResponseSchema
        401:
          description: Authentication required
        403:
          description: Not a member of this Board
    """
    labels = label_service.list_labels(board_id, g.current_user)
    return success_response(label_list_response_schema.dump(labels))


@labels_bp.patch("/<uuid:board_id>/labels/<uuid:label_id>")
@token_required
def update_label(board_id, label_id):
    """Rename and/or recolor a Label.
    ---
    patch:
      summary: Rename/recolor a Label
      tags: [Labels]
      security:
        - bearerAuth: []
      parameters:
        - name: board_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
        - name: label_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      requestBody:
        required: true
        content:
          application/json:
            schema: UpdateLabelSchema
      responses:
        200:
          description: Label updated
          content:
            application/json:
              schema: LabelResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Label not found
    """
    data = update_label_schema.load(request.get_json())
    label = label_service.update_label(board_id, label_id, data, g.current_user)
    return success_response(label_response_schema.dump(label))


@labels_bp.delete("/<uuid:board_id>/labels/<uuid:label_id>")
@token_required
def delete_label(board_id, label_id):
    """Delete a Label and its Card associations.
    ---
    delete:
      summary: Delete a Label
      tags: [Labels]
      security:
        - bearerAuth: []
      parameters:
        - name: board_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
        - name: label_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        204:
          description: Label deleted
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Label not found
    """
    label_service.delete_label(board_id, label_id, g.current_user)
    return "", 204


@labels_bp.post("/<uuid:board_id>/cards/<uuid:card_id>/labels")
@token_required
def assign_label(board_id, card_id):
    """Assign a Label to a Card.
    ---
    post:
      summary: Assign a Label to a Card
      tags: [Labels]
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
            schema: AssignLabelSchema
      responses:
        201:
          description: Label assigned to the Card (or already assigned, idempotently)
          content:
            application/json:
              schema: LabelResponseSchema
        400:
          description: Validation error, or Label not on this Board
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Card or Label not found
    """
    data = assign_label_schema.load(request.get_json())
    card_label = label_service.assign_label(board_id, card_id, data, g.current_user)
    label = Label.query.get(card_label.label_id)
    return success_response(label_response_schema.dump(label), status=201)


@labels_bp.delete("/<uuid:board_id>/cards/<uuid:card_id>/labels/<uuid:label_id>")
@token_required
def remove_label_assignment(board_id, card_id, label_id):
    """Remove a Label's assignment from a Card.
    ---
    delete:
      summary: Remove a Label assignment from a Card
      tags: [Labels]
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
        - name: label_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        204:
          description: Label assignment removed
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Card, Label, or Label assignment not found
    """
    label_service.remove_label_assignment(board_id, card_id, label_id, g.current_user)
    return "", 204
