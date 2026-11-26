/**
 * Maps a backend `ApiError` to the user-readable message(s) defined by
 * design.md's "Error Handling & Toast Mapping" table (Requirement 18.4),
 * so every call site (Toast, inline form error, etc.) uses the same
 * mapping instead of re-deriving its own wording per `error.code`.
 *
 * `AUTHENTICATION_REQUIRED` is handled centrally by `AuthContext`
 * (clear Session, navigate to `/login`, no Toast) rather than via a
 * message shown at the call site — its branch below exists only so the
 * switch stays exhaustive per the table, and is not expected to be
 * rendered.
 *
 * Confirmed against a running `task-management-backend` (Task 2.16):
 * every 409 conflict — duplicate email, already-a-member, and
 * sole-owner — comes back as the single code `CONFLICT`, not the
 * distinct `EMAIL_ALREADY_REGISTERED`/`MEMBERSHIP_ALREADY_EXISTS`/
 * `SOLE_OWNER_CONFLICT` codes design.md's table names (which never
 * actually appear in a response). The backend's own `message` is
 * already a specific, user-presentable sentence per case, so `CONFLICT`
 * passes that straight through instead of guessing a sub-case from the
 * code; `RegisterForm`/`InviteMemberForm` do the same for their
 * inline-error branches, since each of those call sites only has one
 * possible conflict scenario to begin with. Every other code below
 * (`VALIDATION_ERROR`, `AUTHENTICATION_FAILED`, `FORBIDDEN`,
 * `STALE_POSITION`, every `*_NOT_FOUND`) was confirmed to come back
 * exactly as design.md describes.
 */

import { ApiError } from "./apiClient";
import type { ToastContextValue } from "../context/ToastContext";

/** Resource-specific messages for every `*_NOT_FOUND` code the backend emits. */
const NOT_FOUND_MESSAGES: Record<string, string> = {
  BOARD_NOT_FOUND: "Board not found.",
  COLUMN_NOT_FOUND: "Column not found.",
  CARD_NOT_FOUND: "Card not found.",
  LABEL_NOT_FOUND: "Label not found.",
  COMMENT_NOT_FOUND: "Comment not found.",
  ATTACHMENT_NOT_FOUND: "Attachment not found.",
  MEMBERSHIP_NOT_FOUND: "Member not found.",
  USER_NOT_FOUND: "User not found.",
  LABEL_ASSIGNMENT_NOT_FOUND: "Label assignment not found.",
  NOTIFICATION_NOT_FOUND: "Notification not found.",
};

const GENERIC_MESSAGE = "Something went wrong. Please try again.";

/**
 * Returns the single user-readable message for the given `ApiError`, per
 * the "Error Handling & Toast Mapping" table. For `VALIDATION_ERROR`,
 * field-level errors are rendered inline via `getErrorFields()`; this
 * function still returns a sensible generic message as a fallback for
 * call sites that only show one message/Toast and skip per-field errors.
 */
export function getErrorMessage(err: ApiError): string {
  const notFoundMessage = NOT_FOUND_MESSAGES[err.code];
  if (notFoundMessage) return notFoundMessage;

  switch (err.code) {
    case "VALIDATION_ERROR":
      return "Please fix the highlighted fields.";
    case "AUTHENTICATION_FAILED":
      return "Incorrect email or password.";
    case "AUTHENTICATION_REQUIRED":
      return "Authentication required.";
    case "FORBIDDEN":
      return "You don't have permission to do that.";
    case "CONFLICT":
      return err.message;
    case "STALE_POSITION":
      return "This item was moved by someone else — refreshing.";
    case "CROSS_BOARD_REFERENCE":
      return GENERIC_MESSAGE;
    case "INVALID_ASSIGNEE":
      return "That user isn't a member of this board.";
    default:
      return GENERIC_MESSAGE;
  }
}

/**
 * Returns the backend's per-field validation errors (`error.fields`) for
 * inline rendering next to the relevant form field, or `undefined` when
 * the error carries no field-level detail.
 */
export function getErrorFields(
  err: ApiError
): Record<string, string[]> | undefined {
  if (err.code === "VALIDATION_ERROR" || err.fields) {
    return err.fields;
  }
  return undefined;
}

/**
 * Shows the mapped error Toast for `err`, except for
 * `AUTHENTICATION_REQUIRED` — per this file's own table, that case is
 * handled centrally by `AuthContext` (clear Session, navigate to
 * `/login`) with no Toast, since the User is about to leave the page.
 * Every call site that would otherwise call `show("error",
 * getErrorMessage(err))` on a caught `ApiError` calls this instead, so
 * that rule is enforced in one place rather than re-checked at each of
 * them.
 */
export function showErrorToast(show: ToastContextValue["show"], err: ApiError): void {
  if (err.code === "AUTHENTICATION_REQUIRED") return;
  show("error", getErrorMessage(err));
}
