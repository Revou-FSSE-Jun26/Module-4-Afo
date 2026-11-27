"""Marshmallow schemas for the `users` blueprint (Auth_Service).

See design.md "`users` blueprint — Auth_Service" and requirements.md
Requirement 1 (User Registration), Requirement 2 (User Authentication),
Requirement 15 (Password Change), and Requirement 21 (User Profile
Management).
"""

from marshmallow import Schema, ValidationError, fields, validate


def _not_blank(value: str) -> None:
    """Rejects a string that is empty or contains only whitespace."""
    if not value.strip():
        raise ValidationError("Field may not be empty or whitespace-only.")


class RegisterSchema(Schema):
    """Validates a registration request body.

    Validates: Requirements 1.1, 1.3
    """

    email = fields.String(
        required=True,
        validate=[validate.Length(min=1, max=254), validate.Email()],
    )
    password = fields.String(
        required=True,
        load_only=True,
        validate=validate.Length(min=8, max=128),
    )
    name = fields.String(
        required=True,
        validate=[validate.Length(min=1, max=100), _not_blank],
    )


class LoginSchema(Schema):
    """Validates a login request body.

    Validates: Requirements 2.3
    """

    email = fields.String(
        required=True,
        validate=validate.Email(),
    )
    password = fields.String(
        required=True,
        load_only=True,
        validate=validate.Length(min=1),
    )


class ChangePasswordSchema(Schema):
    """Validates a password change request body.

    Validates: Requirements 15.3. `current_password` is checked against
    the authenticated User's stored hash by `user_service.change_password`
    (data-dependent, R15.2), not here; this schema only validates shape
    (both fields present, `new_password` 8-128 chars, matching
    `RegisterSchema.password`'s bound).
    """

    current_password = fields.String(
        required=True,
        load_only=True,
        validate=[validate.Length(min=1), _not_blank],
    )
    new_password = fields.String(
        required=True,
        load_only=True,
        validate=validate.Length(min=8, max=128),
    )


class UpdateProfileSchema(Schema):
    """Validates a profile update request body.

    Validates: Requirement 21.4. Both `name` and `email` are required —
    a full-replace update, the same convention Board rename (R3.5) and
    Label rename (R9.11) already use — with bounds matching
    `RegisterSchema` (R21.2). Whether `email` collides with a different
    User's email is a data-dependent check performed by
    `user_service.update_profile`, not here (R21.3).
    """

    name = fields.String(
        required=True,
        validate=[validate.Length(min=1, max=100), _not_blank],
    )
    email = fields.String(
        required=True,
        validate=[validate.Length(min=1, max=254), validate.Email()],
    )


class UserResponseSchema(Schema):
    """Serializes a User for API responses.

    Never includes `password` or `password_hash` (Requirement 1.4).
    """

    id = fields.String(dump_only=True)
    email = fields.String(dump_only=True)
    name = fields.String(dump_only=True)
