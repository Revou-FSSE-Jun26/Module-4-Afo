"""Routes for the `users` blueprint (Auth_Service).

Every route here requires a valid token, per backend.md Section 4: only
`POST /api/auth/register` and `POST /api/auth/login` (the `auth`
blueprint) are exempt from `@token_required`. See design.md "`users`
blueprint — Auth_Service" and requirements.md Requirement 15 (Password
Change) and Requirement 21 (User Profile Management).

Two `Blueprint` objects live in this module: `users_bp` (registered at
`url_prefix="/api/users"`) for password-change, and `profile_bp` (also
registered at `url_prefix="/api/users"`) for `GET`/`PATCH /api/users/me`
— kept as two separate `Blueprint` objects rather than merged into one,
per design.md's "`users` blueprint — Auth_Service" note.
"""

from flask import Blueprint, g, request

from app.blueprints.users import service as user_service
from app.blueprints.users.schema import (
    ChangePasswordSchema,
    UpdateProfileSchema,
    UserResponseSchema,
)
from app.extensions import token_required
from app.responses import success_response

users_bp = Blueprint("users", __name__)
profile_bp = Blueprint("profile", __name__)

change_password_schema = ChangePasswordSchema()
update_profile_schema = UpdateProfileSchema()
user_response_schema = UserResponseSchema()


@users_bp.patch("/password")
@token_required
def change_password():
    """Change the authenticated User's password.
    ---
    patch:
      summary: Change the authenticated User's password
      tags: [Auth]
      security:
        - bearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema: ChangePasswordSchema
      responses:
        200:
          description: Password changed
          content:
            application/json:
              schema: UserResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required, or current password incorrect
    """
    data = change_password_schema.load(request.get_json())
    user = user_service.change_password(g.current_user, data)
    return success_response(user_response_schema.dump(user))


@profile_bp.get("/me")
@token_required
def get_profile():
    """Get the authenticated User's own profile.
    ---
    get:
      summary: Get my profile
      tags: [Auth]
      security:
        - bearerAuth: []
      responses:
        200:
          description: My profile
          content:
            application/json:
              schema: UserResponseSchema
        401:
          description: Authentication required
    """
    user = user_service.get_profile(g.current_user)
    return success_response(user_response_schema.dump(user))


@profile_bp.patch("/me")
@token_required
def update_profile():
    """Update the authenticated User's name and email.
    ---
    patch:
      summary: Update my profile
      tags: [Auth]
      security:
        - bearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema: UpdateProfileSchema
      responses:
        200:
          description: Profile updated
          content:
            application/json:
              schema: UserResponseSchema
        400:
          description: Validation error
        401:
          description: Authentication required
        409:
          description: Email already registered to another user
    """
    data = update_profile_schema.load(request.get_json())
    user = user_service.update_profile(g.current_user, data)
    return success_response(user_response_schema.dump(user))
