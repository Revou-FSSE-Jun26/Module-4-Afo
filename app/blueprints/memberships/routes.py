"""Routes for the `memberships` blueprint (Membership_Service).

All four routes are protected (`@token_required`), per backend.md Section 4:
only `POST /api/auth/register` and `POST /api/auth/login` are exempt. See
design.md "`memberships` blueprint — Membership_Service" and
requirements.md Requirement 4 (Board Membership Management).
"""

from flask import Blueprint, g, request

from app.blueprints.memberships import service as membership_service
from app.blueprints.memberships.schema import (
    ChangeRoleSchema,
    InviteMemberSchema,
    MembershipResponseSchema,
)
from app.extensions import token_required
from app.responses import success_response

memberships_bp = Blueprint("memberships", __name__)

invite_member_schema = InviteMemberSchema()
change_role_schema = ChangeRoleSchema()
membership_response_schema = MembershipResponseSchema()
membership_list_response_schema = MembershipResponseSchema(many=True)


@memberships_bp.post("/<uuid:board_id>/members")
@token_required
def invite_member(board_id):
    """Invite a registered User to a Board by email.
    ---
    post:
      summary: Invite a registered User to a Board
      tags: [Memberships]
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
            schema: InviteMemberSchema
      responses:
        201:
          description: BoardMembership created
          content:
            application/json:
              schema: MembershipResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        403:
          description: Insufficient role (owner required)
        404:
          description: No registered User matches the invited email
        409:
          description: User is already a member of the board
    """
    data = invite_member_schema.load(request.get_json())
    membership = membership_service.invite_member(board_id, data, g.current_user)
    return success_response(membership_response_schema.dump(membership), status=201)


@memberships_bp.get("/<uuid:board_id>/members")
@token_required
def list_members(board_id):
    """List a Board's members.
    ---
    get:
      summary: List a Board's BoardMemberships
      tags: [Memberships]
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
          description: List of BoardMemberships
          content:
            application/json:
              schema:
                type: array
                items: MembershipResponseSchema
        401:
          description: Authentication required
        403:
          description: Not a member of this board
    """
    members = membership_service.list_members(board_id, g.current_user)
    return success_response(membership_list_response_schema.dump(members))


@memberships_bp.patch("/<uuid:board_id>/members/<uuid:user_id>")
@token_required
def change_role(board_id, user_id):
    """Change a member's Role.
    ---
    patch:
      summary: Change a BoardMembership's Role
      tags: [Memberships]
      security:
        - bearerAuth: []
      parameters:
        - name: board_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
        - name: user_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      requestBody:
        required: true
        content:
          application/json:
            schema: ChangeRoleSchema
      responses:
        200:
          description: BoardMembership updated
          content:
            application/json:
              schema: MembershipResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        403:
          description: Insufficient role (owner required)
        404:
          description: Membership not found
        409:
          description: Change would leave the board with no owner
    """
    data = change_role_schema.load(request.get_json())
    membership = membership_service.change_role(board_id, user_id, data, g.current_user)
    return success_response(membership_response_schema.dump(membership))


@memberships_bp.delete("/<uuid:board_id>/members/<uuid:user_id>")
@token_required
def remove_member(board_id, user_id):
    """Remove a member from a Board.
    ---
    delete:
      summary: Remove a BoardMembership
      tags: [Memberships]
      security:
        - bearerAuth: []
      parameters:
        - name: board_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
        - name: user_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        204:
          description: Membership removed
        401:
          description: Authentication required
        403:
          description: Insufficient role (owner required)
        404:
          description: Membership not found
        409:
          description: Removal would leave the board with no owner
    """
    membership_service.remove_member(board_id, user_id, g.current_user)
    return "", 204
