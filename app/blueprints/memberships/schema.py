"""Marshmallow schemas for the `memberships` blueprint.

See design.md "`memberships` blueprint — Membership_Service" and
requirements.md Requirement 4 (Board Membership Management).
"""

from marshmallow import Schema, fields, validate

#: Roles an owner may assign via invitation or role change. `owner` is
#: intentionally excluded — only Board creation (Requirement 3.1) grants
#: the `owner` role — per Requirement 4.5.
ASSIGNABLE_ROLES = ("member", "viewer")

_role_validator = validate.OneOf(ASSIGNABLE_ROLES)


class InviteMemberSchema(Schema):
    """Validates a request to invite a registered User to a Board by email.

    Requirement 4.5: a Role other than `member`/`viewer` is rejected with
    a validation error.
    """

    email = fields.Email(required=True, validate=validate.Length(max=254))
    role = fields.Str(required=True, validate=_role_validator)


class ChangeRoleSchema(Schema):
    """Validates a request to change an existing member's Role.

    Requirement 4.5: a Role other than `member`/`viewer` is rejected with
    a validation error.
    """

    role = fields.Str(required=True, validate=_role_validator)


class MembershipResponseSchema(Schema):
    """Serializes a BoardMembership for API responses.

    `joined_at` is sourced from the `created_at` column, per design.md's
    note on the `board_memberships` table that `created_at` is "serialized
    as `joined_at` in API responses".
    """

    user_id = fields.UUID()
    name = fields.Str()
    email = fields.Email()
    role = fields.Str()
    joined_at = fields.DateTime(attribute="created_at")


invite_member_schema = InviteMemberSchema()
change_role_schema = ChangeRoleSchema()
membership_response_schema = MembershipResponseSchema()
