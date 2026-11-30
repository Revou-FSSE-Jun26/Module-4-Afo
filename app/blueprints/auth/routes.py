"""Routes for the `auth` blueprint (Auth_Service).

Both routes are public (no `@token_required`), per backend.md Section 4:
`POST /api/auth/register` and `POST /api/auth/login` are the only two
exempt endpoints. See design.md "`auth` blueprint — Auth_Service" and
requirements.md Requirement 1 (User Registration) and Requirement 2
(User Authentication).
"""

from flask import Blueprint, request

from app.blueprints.auth import service as auth_service
from app.blueprints.auth.schema import LoginSchema, RegisterSchema
from app.blueprints.users.schema import UserResponseSchema
from app.responses import success_response

auth_bp = Blueprint("auth", __name__)

register_schema = RegisterSchema()
login_schema = LoginSchema()
user_response_schema = UserResponseSchema()


@auth_bp.post("/register")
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


@auth_bp.post("/login")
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
