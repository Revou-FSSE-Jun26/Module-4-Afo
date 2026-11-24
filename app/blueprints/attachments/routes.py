"""Routes for the `attachments` blueprint (Attachment_Service).

All three routes are protected (`@token_required`), per backend.md Section
4: only `POST /api/auth/register` and `POST /api/auth/login` are exempt.
See design.md "`attachments` blueprint — Attachment_Service" and
requirements.md Requirement 11 (Attachment Management).

Registered on the app factory under the `/api/boards` prefix (Task 17.3),
so these routes resolve to `/api/boards/<board_id>/cards/<card_id>/
attachments...`.

Unlike the other blueprints' write routes, `add_attachment` receives a
`multipart/form-data` upload rather than a JSON body: the file itself is
read from `request.files["file"]` (a Werkzeug `FileStorage`), and
`filename` is taken from the `filename` form field if supplied, falling
back to the uploaded file's own `.filename` attribute. `AddAttachmentSchema`
still validates the resulting `filename` (R11.6); the file's byte size is
read directly from the stream (Marshmallow cannot inspect a stream's
length declaratively — see `attachments/schema.py`).
"""

from io import BytesIO

from flask import Blueprint, g, request
from marshmallow import ValidationError

from app.blueprints.attachments import service as attachment_service
from app.blueprints.attachments.schema import AddAttachmentSchema, AttachmentResponseSchema
from app.extensions import token_required
from app.responses import success_response

attachments_bp = Blueprint("attachments", __name__)

add_attachment_schema = AddAttachmentSchema()
attachment_response_schema = AttachmentResponseSchema()
attachment_list_response_schema = AttachmentResponseSchema(many=True)


@attachments_bp.post("/<uuid:board_id>/cards/<uuid:card_id>/attachments")
@token_required
def add_attachment(board_id, card_id):
    """Add an Attachment to a Card (multipart/form-data upload, max 10MB).
    ---
    post:
      summary: Add an Attachment to a Card
      tags: [Attachments]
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
          multipart/form-data:
            schema:
              type: object
              properties:
                file:
                  type: string
                  format: binary
                filename:
                  type: string
                  description: Optional override for the uploaded file's name
              required:
                - file
      responses:
        201:
          description: Attachment created
          content:
            application/json:
              schema: AttachmentResponseSchema
        400:
          description: Validation error, missing file, or file exceeds 10 MB
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Card not found
    """
    file_obj = request.files.get("file")
    if file_obj is None:
        raise ValidationError({"file": ["No file was uploaded."]})

    filename = request.form.get("filename") or file_obj.filename
    data = add_attachment_schema.load({"filename": filename})

    file_bytes = file_obj.read()
    file_size_bytes = len(file_bytes)

    attachment = attachment_service.add_attachment(
        board_id,
        card_id,
        data["filename"],
        BytesIO(file_bytes),
        file_size_bytes,
        g.current_user,
    )
    return success_response(attachment_response_schema.dump(attachment), status=201)


@attachments_bp.get("/<uuid:board_id>/cards/<uuid:card_id>/attachments")
@token_required
def list_attachments(board_id, card_id):
    """List a Card's Attachments, ascending by upload time.
    ---
    get:
      summary: List a Card's Attachments
      tags: [Attachments]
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
          description: List of Attachments
          content:
            application/json:
              schema:
                type: array
                items: AttachmentResponseSchema
        401:
          description: Authentication required
        403:
          description: Not a member of this board
        404:
          description: Card not found
    """
    attachments = attachment_service.list_attachments(board_id, card_id, g.current_user)
    return success_response(attachment_list_response_schema.dump(attachments))


@attachments_bp.delete("/<uuid:board_id>/cards/<uuid:card_id>/attachments/<uuid:attachment_id>")
@token_required
def delete_attachment(board_id, card_id, attachment_id):
    """Delete an Attachment.
    ---
    delete:
      summary: Delete an Attachment
      tags: [Attachments]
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
        - name: attachment_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        204:
          description: Attachment deleted
        401:
          description: Authentication required
        403:
          description: Insufficient role (member required)
        404:
          description: Attachment not found
    """
    attachment_service.delete_attachment(board_id, card_id, attachment_id, g.current_user)
    return "", 204
