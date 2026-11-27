/**
 * Unique fixture-data generators (design.md Correctness Property 1): every
 * Board/Column/Card/Label name and every registration email a Journey
 * creates must be distinct across Journeys and across runs, so no test
 * ever collides with, or depends on, another test's leftover data.
 */

import { randomUUID } from "crypto";

export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}-${randomUUID().slice(0, 8)}`;
}

export function uniqueEmail(): string {
  return `e2e-${Date.now()}-${randomUUID().slice(0, 8)}@example.com`;
}

/**
 * A backend-id's UUID shape, for anchoring a `getByTestId` regex to the
 * exact entity-scoped id (e.g. `column-{uuid}`) without also matching a
 * longer testid that merely starts with the same prefix (e.g.
 * `column-rename-input-{uuid}`) — used whenever a UI-created entity's id
 * isn't already known from an API-setup call.
 */
export const UUID_RE = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
