"""Routes for the `users` blueprint (Auth_Service).

`register`/`login` are public (no `@token_required`), per backend.md
Section 4: `POST /api/auth/register` and `POST /api/auth/login` are the
only two exempt endpoints. `change_password` requires a valid token like
every other endpoint. See design.md "`users` blueprint — Auth_Service" and
requirements.md Requirement 1 (User Registration), Requirement 2 (User
Authentication), and Requirement 15 (Password Change).
"""

from flask import Blueprint, g, request

from app.blueprints.users import service as auth_service
from app.blueprints.users.schema import (
    ChangePasswordSchema,
    LoginSchema,
    RegisterSchema,
    UserResponseSchema,
)
from app.extensions import token_required
from app.responses import success_response

users_bp = Blueprint("users", __name__)

register_schema = RegisterSchema()
login_schema = LoginSchema()
change_password_schema = ChangePasswordSchema()
user_response_schema = UserResponseSchema()


@users_bp.post("/register")
def register():
    """Register a new User.
    ---
    post:
      summary: Register a new User
      tags: [Auth]
      requestBody:
        required: true
        content:
          application/json:
            schema: RegisterSchema
      responses:
        201:
          description: User created
          content:
            application/json:
              schema: UserResponseSchema
        400:
          description: Validation error
        409:
          description: Email already registered
    """
    data = register_schema.load(request.get_json())
    user = auth_service.register_user(data)
    return success_response(user_response_schema.dump(user), status=201)


@users_bp.post("/login")
def login():
    """Log in with an email and password.
    ---
    post:
      summary: Log in and obtain an authentication token
      tags: [Auth]
      requestBody:
        required: true
        content:
          application/json:
            schema: LoginSchema
      responses:
        200:
          description: Authenticated successfully
          content:
            application/json:
              schema:
                allOf:
                  - UserResponseSchema
                  - type: object
                    properties:
                      token:
                        type: string
        400:
          description: Validation error
        401:
          description: Invalid email or password
    """
    data = login_schema.load(request.get_json())
    user, token = auth_service.login_user(data)
    return success_response({"token": token, **user_response_schema.dump(user)})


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
    user = auth_service.change_password(g.current_user, data)
    return success_response(user_response_schema.dump(user))
