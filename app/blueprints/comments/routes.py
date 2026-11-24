"""Routes for the `comments` blueprint (Comment_Service).

All four routes are protected (`@token_required`), per backend.md Section
4: only `POST /api/auth/register` and `POST /api/auth/login` are exempt.
See design.md "`comments` blueprint — Comment_Service" and requirements.md
Requirement 10 (Card Comments).

Registered on the app factory under the `/api/boards` prefix (Task 16.3),
so these routes resolve to `/api/boards/<board_id>/cards/<card_id>/
comments...`.
"""

from flask import Blueprint, g, request

from app.blueprints.comments import service as comment_service
from app.blueprints.comments.schema import (
    AddCommentSchema,
    CommentResponseSchema,
    UpdateCommentSchema,
)
from app.extensions import token_required
from app.responses import success_response

comments_bp = Blueprint("comments", __name__)

add_comment_schema = AddCommentSchema()
update_comment_schema = UpdateCommentSchema()
comment_response_schema = CommentResponseSchema()
comment_list_response_schema = CommentResponseSchema(many=True)


@comments_bp.post("/<uuid:board_id>/cards/<uuid:card_id>/comments")
@token_required
def add_comment(board_id, card_id):
    """Add a Comment to a Card.
    ---
    post:
      summary: Add a Comment to a Card
      tags: [Comments]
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
            schema: AddCommentSchema
      responses:
        201:
          description: Comment created
          content:
            application/json:
              schema: CommentResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Card not found
    """
    data = add_comment_schema.load(request.get_json())
    comment = comment_service.add_comment(board_id, card_id, data, g.current_user)
    return success_response(comment_response_schema.dump(comment), status=201)


@comments_bp.get("/<uuid:board_id>/cards/<uuid:card_id>/comments")
@token_required
def list_comments(board_id, card_id):
    """List a Card's Comments, ascending by creation time.
    ---
    get:
      summary: List a Card's Comments
      tags: [Comments]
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
      responses:
        200:
          description: List of Comments
          content:
            application/json:
              schema:
                type: array
                items: CommentResponseSchema
        401:
          description: Authentication required
        403:
          description: Not a member of this board
        404:
          description: Card not found
    """
    comments = comment_service.list_comments(board_id, card_id, g.current_user)
    return success_response(comment_list_response_schema.dump(comments))


@comments_bp.patch("/<uuid:board_id>/cards/<uuid:card_id>/comments/<uuid:comment_id>")
@token_required
def edit_comment(board_id, card_id, comment_id):
    """Edit a Comment's body.
    ---
    patch:
      summary: Edit a Comment
      tags: [Comments]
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
        - name: comment_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      requestBody:
        required: true
        content:
          application/json:
            schema: UpdateCommentSchema
      responses:
        200:
          description: Comment edited
          content:
            application/json:
              schema: CommentResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        403:
          description: Not the Comment's author
        404:
          description: Comment not found
    """
    data = update_comment_schema.load(request.get_json())
    comment = comment_service.edit_comment(board_id, card_id, comment_id, data, g.current_user)
    return success_response(comment_response_schema.dump(comment))


@comments_bp.delete("/<uuid:board_id>/cards/<uuid:card_id>/comments/<uuid:comment_id>")
@token_required
def delete_comment(board_id, card_id, comment_id):
    """Delete a Comment.
    ---
    delete:
      summary: Delete a Comment
      tags: [Comments]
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
        - name: comment_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        204:
          description: Comment deleted
        401:
          description: Authentication required
        403:
          description: Not the Comment's author or the Board's owner
        404:
          description: Comment not found
    """
    comment_service.delete_comment(board_id, card_id, comment_id, g.current_user)
    return "", 204
