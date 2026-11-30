"""Builds the OpenAPI document describing every endpoint in the API.

See design.md "Components and Interfaces -> API documentation
(OpenAPI/Swagger)" and requirements.md Requirement 14 (API Documentation).

A single `apispec.APISpec` instance (OpenAPI 3.0.x) is built from the same
Marshmallow schemas already used for request validation and response
serialization in every blueprint's `schema.py` (R14.4), plus each route's
own YAML-in-docstring operation block (parameters, requestBody, responses).
Nothing here hand-declares a request/response shape a second time.

Building the spec needs the real Flask `app` instance with every blueprint
already registered: `apispec_webframeworks.flask.FlaskPlugin` resolves each
view function's URL rule via `current_app.view_functions`/`url_map`
(`apispec_webframeworks.flask.FlaskPlugin._rule_for_view`), which only
exist once `create_app()` has registered the blueprints. Consequently this
module's `spec` is built eagerly at import time, but importing it requires
an active Flask application context (e.g. `with app.app_context(): from
app.openapi import spec`), mirroring the `with app.app_context(): from app
import models` pattern already used in `app/__init__.py`. Task 20.2 (the
`/api/openapi.json`/`/api/docs` routes, not implemented here) is
responsible for importing this module inside such a context.
"""

from apispec import APISpec
from apispec.ext.marshmallow import MarshmallowPlugin
from apispec_webframeworks.flask import FlaskPlugin

from app.blueprints.analytics.routes import clear_done_column, get_board_analytics, set_done_column
from app.blueprints.analytics.schema import BoardAnalyticsResponseSchema, SetDoneColumnSchema
from app.blueprints.attachments.routes import (
    add_attachment,
    delete_attachment,
    list_attachments,
)
from app.blueprints.attachments.schema import AddAttachmentSchema, AttachmentResponseSchema
from app.blueprints.auth.routes import login, register
from app.blueprints.auth.schema import LoginSchema, RegisterSchema
from app.blueprints.boards.routes import create_board, delete_board, get_board, list_boards, update_board
from app.blueprints.boards.schema import (
    BoardDetailResponseSchema,
    BoardResponseSchema,
    CreateBoardSchema,
    UpdateBoardSchema,
)
from app.blueprints.cards.routes import (
    create_card,
    delete_card,
    get_card,
    list_my_cards,
    move_card,
    update_card,
)
from app.blueprints.cards.schema import (
    CardResponseSchema,
    CreateCardSchema,
    MoveCardSchema,
    MyTaskCardSchema,
    UpdateCardSchema,
)
from app.blueprints.columns.routes import create_column, delete_column, rename_column, reorder_column
from app.blueprints.columns.schema import (
    ColumnResponseSchema,
    CreateColumnSchema,
    RenameColumnSchema,
    ReorderColumnSchema,
)
from app.blueprints.comments.routes import add_comment, delete_comment, list_comments
from app.blueprints.comments.schema import AddCommentSchema, CommentResponseSchema
from app.blueprints.labels.routes import (
    assign_label,
    create_label,
    delete_label,
    list_labels,
    remove_label_assignment,
    update_label,
)
from app.blueprints.labels.schema import (
    AssignLabelSchema,
    CreateLabelSchema,
    LabelResponseSchema,
    UpdateLabelSchema,
)
from app.blueprints.memberships.routes import change_role, invite_member, list_members, remove_member
from app.blueprints.memberships.schema import (
    ChangeRoleSchema,
    InviteMemberSchema,
    MembershipResponseSchema,
)
from app.blueprints.notifications.routes import list_notifications, mark_all_read, mark_read, unread_count
from app.blueprints.notifications.schema import NotificationResponseSchema
from app.blueprints.search.routes import search
from app.blueprints.search.schema import SearchResultSchema
from app.blueprints.users.routes import get_profile, update_profile
from app.blueprints.users.schema import UpdateProfileSchema, UserResponseSchema

#: Every top-level input/output Marshmallow schema class across the 8
#: blueprints, registered into `spec.components.schemas` under its own
#: class name. Nested-only schemas (e.g. `boards/schema.py`'s
#: `ColumnSummarySchema`/`CardSummarySchema`) are intentionally omitted
#: here: apispec's `MarshmallowPlugin` auto-registers a schema referenced
#: via `fields.Nested` the first time it encounters it while converting
#: `BoardDetailResponseSchema`.
_SCHEMAS = [
    RegisterSchema,
    LoginSchema,
    UserResponseSchema,
    UpdateProfileSchema,
    CreateBoardSchema,
    UpdateBoardSchema,
    BoardResponseSchema,
    BoardDetailResponseSchema,
    InviteMemberSchema,
    ChangeRoleSchema,
    MembershipResponseSchema,
    NotificationResponseSchema,
    CreateColumnSchema,
    RenameColumnSchema,
    ReorderColumnSchema,
    ColumnResponseSchema,
    CreateCardSchema,
    UpdateCardSchema,
    MoveCardSchema,
    CardResponseSchema,
    MyTaskCardSchema,
    CreateLabelSchema,
    UpdateLabelSchema,
    AssignLabelSchema,
    LabelResponseSchema,
    AddCommentSchema,
    CommentResponseSchema,
    AddAttachmentSchema,
    AttachmentResponseSchema,
    SearchResultSchema,
    BoardAnalyticsResponseSchema,
    SetDoneColumnSchema,
]

#: Every route view function across the 10 blueprints, in the same order as
#: `app/__init__.py` registers their blueprints. Each function's docstring
#: carries the YAML operation block (`---` onward) that
#: `apispec_webframeworks.flask.FlaskPlugin` reads via `spec.path(view=...)`.
_VIEWS = [
    # auth blueprint (Auth_Service) -- the only two public routes.
    register,
    login,
    # profile_bp (Auth_Service, GET/PATCH /api/users/me).
    get_profile,
    update_profile,
    # boards blueprint (Board_Service).
    create_board,
    list_boards,
    get_board,
    update_board,
    delete_board,
    # memberships blueprint (Membership_Service).
    invite_member,
    list_members,
    change_role,
    remove_member,
    # notifications blueprint (Notification_Service).
    list_notifications,
    unread_count,
    mark_read,
    mark_all_read,
    # columns blueprint (Column_Service).
    create_column,
    rename_column,
    delete_column,
    reorder_column,
    # cards blueprint (Card_Service).
    create_card,
    get_card,
    update_card,
    delete_card,
    move_card,
    # my_cards_bp (Card_Service, GET /api/cards/mine -- Requirement 22).
    list_my_cards,
    # labels blueprint (Label_Service).
    create_label,
    list_labels,
    update_label,
    delete_label,
    assign_label,
    remove_label_assignment,
    # comments blueprint (Comment_Service).
    add_comment,
    list_comments,
    delete_comment,
    # attachments blueprint (Attachment_Service).
    add_attachment,
    list_attachments,
    delete_attachment,
    # search blueprint (Search_Service).
    search,
    # analytics blueprint (Analytics_Service).
    get_board_analytics,
    set_done_column,
    clear_done_column,
]


def _build_spec():
    """Builds and returns the fully-populated `APISpec` instance."""
    spec = APISpec(
        title="Task Management Backend API",
        version="1.0.0",
        openapi_version="3.0.3",
        plugins=[FlaskPlugin(), MarshmallowPlugin()],
    )

    # Matches the existing token-based `@token_required` authentication
    # (R14.6): every protected operation lists `bearerAuth` under
    # `security` in its own docstring.
    spec.components.security_scheme("bearerAuth", {"type": "http", "scheme": "bearer"})

    for schema_cls in _SCHEMAS:
        spec.components.schema(schema_cls.__name__, schema=schema_cls)

    for view in _VIEWS:
        spec.path(view=view)

    return spec


spec = _build_spec()
