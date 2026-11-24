"""Global Flask error handler.

Registers handlers that translate every typed exception in
`app/exceptions.py`, Marshmallow's `ValidationError`, and any other
unhandled exception into the `{"error": {"code", "message", "fields"?}}`
envelope and the HTTP status defined by `backend.md` Sections 3 and 5
(`fields` is present only for validation errors). No service ever
constructs an HTTP response directly; this module is the single place
that performs the exception -> envelope/status translation, per the
design's "Error Handling" section.
"""

import logging

from marshmallow import ValidationError
from werkzeug.exceptions import HTTPException

from app.exceptions import (
    AppError,
    AttachmentNotFoundException,
    AuthenticationFailedException,
    AuthenticationRequiredException,
    BoardNotFoundException,
    CardNotFoundException,
    ColumnNotFoundException,
    CommentDeleteForbiddenException,
    CommentEditForbiddenException,
    CommentNotFoundException,
    CrossBoardReferenceException,
    EmailAlreadyRegisteredException,
    IncorrectPasswordException,
    InsufficientRoleException,
    InvalidAssigneeException,
    LabelAssignmentNotFoundException,
    LabelNotFoundException,
    MembershipAlreadyExistsException,
    MembershipNotFoundException,
    NotBoardMemberException,
    NotificationNotFoundException,
    SoleOwnerConflictException,
    StalePositionException,
    UserNotFoundException,
)

logger = logging.getLogger(__name__)

# Maps each typed exception to its HTTP status, per design.md's "Error
# Handling" section and backend.md Section 5's expected-exception table.
_EXCEPTION_STATUS_MAP = {
    CrossBoardReferenceException: 400,
    InvalidAssigneeException: 400,
    AuthenticationFailedException: 401,
    IncorrectPasswordException: 401,
    AuthenticationRequiredException: 401,
    NotBoardMemberException: 403,
    InsufficientRoleException: 403,
    CommentDeleteForbiddenException: 403,
    CommentEditForbiddenException: 403,
    UserNotFoundException: 404,
    BoardNotFoundException: 404,
    MembershipNotFoundException: 404,
    ColumnNotFoundException: 404,
    CardNotFoundException: 404,
    LabelNotFoundException: 404,
    LabelAssignmentNotFoundException: 404,
    CommentNotFoundException: 404,
    AttachmentNotFoundException: 404,
    NotificationNotFoundException: 404,
    EmailAlreadyRegisteredException: 409,
    MembershipAlreadyExistsException: 409,
    SoleOwnerConflictException: 409,
    StalePositionException: 409,
}


def _error_body(code, message, fields=None):
    error = {"code": code, "message": message}
    if fields is not None:
        error["fields"] = fields
    return {"error": error}


def handle_app_error(error: AppError):
    """Maps every `app/exceptions.py` exception to its envelope/status."""
    status = _EXCEPTION_STATUS_MAP.get(type(error), 500)
    return _error_body(error.code, error.message), status


def handle_validation_error(error: ValidationError):
    """Maps a Marshmallow `schema.load()` failure to 400 + field errors."""
    return (
        _error_body(
            "VALIDATION_ERROR",
            "The request could not be validated.",
            fields=error.messages,
        ),
        400,
    )


def handle_http_exception(error: HTTPException):
    """Passes through Flask/Werkzeug HTTP errors (e.g. 404 on an unknown
    route, 405 on a disallowed method) in the standard error envelope,
    instead of letting them fall through to the generic 500 handler."""
    status = error.code or 500
    code = (error.name or "HTTP_ERROR").upper().replace(" ", "_")
    return _error_body(code, error.description or error.name), status


def handle_unexpected_error(error: Exception):
    """Catches any exception not covered above. Never leaks internal
    detail (tracebacks, DB errors, etc.) to the client; logs it instead."""
    logger.exception("Unhandled exception while processing request")
    return _error_body("INTERNAL_ERROR", "An unexpected error occurred."), 500


def register_error_handlers(app):
    """Registers every error handler on the given Flask app instance."""
    app.register_error_handler(AppError, handle_app_error)
    app.register_error_handler(ValidationError, handle_validation_error)
    app.register_error_handler(HTTPException, handle_http_exception)
    app.register_error_handler(Exception, handle_unexpected_error)
