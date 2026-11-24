import type { Role } from "../types/membership";

/**
 * Pure Role predicates (design.md "Role derivation").
 *
 * The frontend derives the current User's Role on a Board from the
 * backend's response and uses these predicates to decide which mutating
 * controls (create, rename, delete, move, invite, assign) are rendered,
 * per Requirement 16.1. Components must call these instead of
 * re-implementing Role checks inline (design.md Property 2).
 */

/** Only the Board owner can rename/delete the Board (R5, R6). */
export const canEditBoard = (role: Role | null) => role === "owner";

/** Only the Board owner can invite/remove Members or change their Role (R8). */
export const canManageMembers = (role: Role | null) => role === "owner";

/**
 * Owners and Members can mutate Board content. Gates: columns (R7), card
 * CRUD (R9), card move (R10), drag (R11), labels (R12), comments (R13
 * add/delete-by-author still applies on top), attachments (R14).
 */
export const canEditContent = (role: Role | null) =>
  role === "owner" || role === "member";
