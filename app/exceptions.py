"""Typed exception hierarchy for application-level error handling.

Every exception here carries a stable, uppercase `code` class attribute
(per `backend.md` Section 3 and 5) that the global error handler (added in
a later task, `app/error_handlers.py`) reads into the
`{"error": {"code", "message", "fields"?}}` response envelope and maps to
an HTTP status, per the design's "Error Handling" table. Services raise
these exceptions for expected business failures; they never build HTTP
responses themselves.

Marshmallow's own `ValidationError` (raised by `schema.load()` failures)
is handled by the same global error handler and mapped to
`code="VALIDATION_ERROR"` / HTTP 400 — it is not redefined here since it
already exists in the `marshmallow` package.
"""


class AppError(Exception):
    """Base class for every application-specific exception.

    Subclasses set a class-level `code` string matching the design's Error
    Handling table. `message` defaults to `default_message` but may be
    overridden per-instance (e.g. `CardNotFoundException("Card not found")`).
    """

    code = "INTERNAL_ERROR"
    default_message = "An unexpected error occurred."

    def __init__(self, message=None):
        self.message = message or self.default_message
        super().__init__(self.message)


class CrossBoardReferenceException(AppError):
    """A move/assignment references a resource on a different Board than
    the operation's target Board (R8.3, R9.5)."""

    code = "CROSS_BOARD_REFERENCE"
    default_message = "The referenced resource does not belong to the same board."


class AuthenticationFailedException(AppError):
    """Login with an unknown email or a wrong password (R2.4)."""

    code = "AUTHENTICATION_FAILED"
    default_message = "Invalid email or password."


class IncorrectPasswordException(AppError):
    """A password change request's `current_password` doesn't match the
    authenticated User's stored password hash (R15.2)."""

    code = "AUTHENTICATION_FAILED"
    default_message = "Current password is incorrect."


class AuthenticationRequiredException(AppError):
    """A protected route was accessed with a missing, malformed, or
    expired token (R2.6)."""

    code = "AUTHENTICATION_REQUIRED"
    default_message = "Authentication required."


class NotBoardMemberException(AppError):
    """The requester has no BoardMembership on the derived Board
    (R3.4, R4.11, R12.4)."""

    code = "FORBIDDEN"
    default_message = "You are not a member of this board."


class InsufficientRoleException(AppError):
    """The requester's role is below the operation's minimum required
    role (R3.6, R4.4, R5.4, R6.4, R7.6, R8.7, R9.8, R10.6, R11.4)."""

    code = "FORBIDDEN"
    default_message = "You do not have permission to perform this action."


class CommentDeleteForbiddenException(AppError):
    """The requester is neither the Comment's author nor the Board's
    owner (R10.4)."""

    code = "FORBIDDEN"
    default_message = "You do not have permission to delete this comment."


class CommentEditForbiddenException(AppError):
    """The requester did not author the Comment they are trying to edit."""

    code = "FORBIDDEN"
    default_message = "You do not have permission to edit this comment."


class UserNotFoundException(AppError):
    """An invited email matches no registered User (R4.3)."""

    code = "USER_NOT_FOUND"
    default_message = "User not found."


class BoardNotFoundException(AppError):
    """A Board id does not exist (R3.8)."""

    code = "BOARD_NOT_FOUND"
    default_message = "Board not found."


class MembershipNotFoundException(AppError):
    """The target User has no BoardMembership on the Board (R4.7)."""

    code = "MEMBERSHIP_NOT_FOUND"
    default_message = "Membership not found."


class ColumnNotFoundException(AppError):
    """A Column id is missing or not on the path's Board
    (R5.5, R7.8, R8.4)."""

    code = "COLUMN_NOT_FOUND"
    default_message = "Column not found."


class CardNotFoundException(AppError):
    """A Card id is missing or not on the path's Column/Board (R7.7)."""

    code = "CARD_NOT_FOUND"
    default_message = "Card not found."


class LabelNotFoundException(AppError):
    """A Label id is missing or not on the path's Board (R9.9)."""

    code = "LABEL_NOT_FOUND"
    default_message = "Label not found."


class LabelAssignmentNotFoundException(AppError):
    """Removing a non-existent Card-Label association (R9.7)."""

    code = "LABEL_ASSIGNMENT_NOT_FOUND"
    default_message = "Label is not assigned to this card."


class CommentNotFoundException(AppError):
    """A Comment id is missing or not on the path's Card (R10.7)."""

    code = "COMMENT_NOT_FOUND"
    default_message = "Comment not found."


class AttachmentNotFoundException(AppError):
    """An Attachment id is missing or not on the path's Card (R11.5)."""

    code = "ATTACHMENT_NOT_FOUND"
    default_message = "Attachment not found."


class EmailAlreadyRegisteredException(AppError):
    """A case-insensitive duplicate email at registration (R1.2)."""

    code = "CONFLICT"
    default_message = "A user with this email is already registered."


class MembershipAlreadyExistsException(AppError):
    """An invited email is already a member of the Board (R4.2)."""

    code = "CONFLICT"
    default_message = "This user is already a member of the board."


class SoleOwnerConflictException(AppError):
    """A role-change or removal would leave the Board with zero owners
    (R4.9)."""

    code = "CONFLICT"
    default_message = "The board must have at least one owner."


class StalePositionException(AppError):
    """A `version` mismatch on a Column reorder or Card move
    (R6.3, R8.6)."""

    code = "STALE_POSITION"
    default_message = "This item was modified by someone else. Please retry."


class InvalidAssigneeException(AppError):
    """An assignment target has no BoardMembership on the Card's Board
    (R16.4)."""

    code = "INVALID_ASSIGNEE"
    default_message = "The assignee must be a member of this board."


class NotificationNotFoundException(AppError):
    """A Notification id does not exist, or does not belong to the
    requesting User (R17.10)."""

    code = "NOTIFICATION_NOT_FOUND"
    default_message = "Notification not found."
