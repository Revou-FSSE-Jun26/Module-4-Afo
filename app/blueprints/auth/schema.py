"""Marshmallow schemas for the `auth` blueprint (Auth_Service).

See design.md "`auth` blueprint — Auth_Service" and requirements.md
Requirement 1 (User Registration) and Requirement 2 (User Authentication).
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
