/**
 * Direct-API precondition helpers (design.md "Test data strategy": API
 * setup, UI verification). Each function calls the same backend REST
 * endpoints the frontend itself calls — no DB-direct shortcut — so a
 * precondition step exercises a real, currently-passing API contract
 * rather than a fixture-only code path (design.md Correctness Property 3).
 *
 * Every endpoint here requires a bearer token; `apiLogin` is the only one
 * that doesn't, since it's what produces that token in the first place.
 */

import type { APIRequestContext } from "@playwright/test";
import { API_BASE_URL } from "./env";
import type { TestUserCredentials } from "./env";

export interface TestBoard {
  id: string;
  name: string;
}

export interface TestColumn {
  id: string;
  boardId: string;
  name: string;
}

export interface TestCard {
  id: string;
  boardId: string;
  columnId: string;
  title: string;
  version: number;
}

export interface TestLabel {
  id: string;
  boardId: string;
  name: string;
  color: string;
}

async function unwrap<T>(response: {
  ok: () => boolean;
  status: () => number;
  text: () => Promise<string>;
  json: () => Promise<{ data: T }>;
}): Promise<T> {
  if (!response.ok()) {
    throw new Error(`API setup call failed: ${response.status()} ${await response.text()}`);
  }
  const body = await response.json();
  return body.data;
}

function authHeader(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

export async function apiLogin(
  request: APIRequestContext,
  credentials: TestUserCredentials
): Promise<{ token: string; userId: string }> {
  const response = await request.post(`${API_BASE_URL}/api/auth/login`, {
    data: { email: credentials.email, password: credentials.password },
  });
  const data = await unwrap<{ token: string; id: string }>(response);
  return { token: data.token, userId: data.id };
}

export async function createTestBoard(
  request: APIRequestContext,
  token: string,
  name: string
): Promise<TestBoard> {
  const response = await request.post(`${API_BASE_URL}/api/boards`, {
    headers: authHeader(token),
    data: { name },
  });
  const data = await unwrap<{ id: string; name: string }>(response);
  return { id: data.id, name: data.name };
}

export async function createColumn(
  request: APIRequestContext,
  token: string,
  board: TestBoard,
  name: string
): Promise<TestColumn> {
  const response = await request.post(`${API_BASE_URL}/api/boards/${board.id}/columns`, {
    headers: authHeader(token),
    data: { name },
  });
  const data = await unwrap<{ id: string; name: string }>(response);
  return { id: data.id, boardId: board.id, name: data.name };
}

export async function createCard(
  request: APIRequestContext,
  token: string,
  column: TestColumn,
  title: string,
  extra: Record<string, unknown> = {}
): Promise<TestCard> {
  const response = await request.post(
    `${API_BASE_URL}/api/boards/${column.boardId}/columns/${column.id}/cards`,
    {
      headers: authHeader(token),
      data: { title, ...extra },
    }
  );
  const data = await unwrap<{ id: string; title: string; version: number }>(response);
  return {
    id: data.id,
    boardId: column.boardId,
    columnId: column.id,
    title: data.title,
    version: data.version,
  };
}

/**
 * Moves a Card to a new Column/position via the backend's own move
 * endpoint. Used only by `req07-card-move-persistence.spec.ts`, as the
 * design.md-sanctioned fallback for when `@dnd-kit`'s default keyboard
 * sensor doesn't support a cross-Column move (its coordinate getter only
 * reorders within one `SortableContext`, and each Column is its own) —
 * Requirement 7 cares about the move's outcome and persistence, not which
 * input method produced it.
 */
export async function moveCard(
  request: APIRequestContext,
  token: string,
  card: TestCard,
  targetColumnId: string,
  targetPosition: number
): Promise<void> {
  const response = await request.patch(
    `${API_BASE_URL}/api/boards/${card.boardId}/cards/${card.id}/move`,
    {
      headers: authHeader(token),
      data: {
        target_column_id: targetColumnId,
        target_position: targetPosition,
        version: card.version,
      },
    }
  );
  await unwrap(response);
}

export async function createLabel(
  request: APIRequestContext,
  token: string,
  board: TestBoard,
  name: string,
  color: string
): Promise<TestLabel> {
  const response = await request.post(`${API_BASE_URL}/api/boards/${board.id}/labels`, {
    headers: authHeader(token),
    data: { name, color },
  });
  const data = await unwrap<{ id: string; name: string; color: string }>(response);
  return { id: data.id, boardId: board.id, name: data.name, color: data.color };
}

export async function assignLabel(
  request: APIRequestContext,
  token: string,
  card: TestCard,
  labelId: string
): Promise<void> {
  const response = await request.post(
    `${API_BASE_URL}/api/boards/${card.boardId}/cards/${card.id}/labels`,
    {
      headers: authHeader(token),
      data: { label_id: labelId },
    }
  );
  await unwrap(response);
}

export async function inviteMember(
  request: APIRequestContext,
  token: string,
  board: TestBoard,
  email: string,
  role: "member" | "viewer"
): Promise<void> {
  const response = await request.post(`${API_BASE_URL}/api/boards/${board.id}/members`, {
    headers: authHeader(token),
    data: { email, role },
  });
  await unwrap(response);
}

export async function assignCard(
  request: APIRequestContext,
  token: string,
  card: TestCard,
  assigneeId: string | null
): Promise<void> {
  const response = await request.patch(
    `${API_BASE_URL}/api/boards/${card.boardId}/columns/${card.columnId}/cards/${card.id}`,
    {
      headers: authHeader(token),
      data: { assignee_id: assigneeId },
    }
  );
  await unwrap(response);
}

export async function addComment(
  request: APIRequestContext,
  token: string,
  card: TestCard,
  body: string
): Promise<{ id: string }> {
  const response = await request.post(
    `${API_BASE_URL}/api/boards/${card.boardId}/cards/${card.id}/comments`,
    {
      headers: authHeader(token),
      data: { body },
    }
  );
  const data = await unwrap<{ id: string }>(response);
  return { id: data.id };
}

/** Swallows a 404 (already deleted) — cleanup never fails the test it runs after (Correctness Property 4). */
export async function deleteBoard(
  request: APIRequestContext,
  token: string,
  board: TestBoard
): Promise<void> {
  const response = await request.delete(`${API_BASE_URL}/api/boards/${board.id}`, {
    headers: authHeader(token),
  });
  if (!response.ok() && response.status() !== 404) {
    throw new Error(`deleteBoard failed: ${response.status()} ${await response.text()}`);
  }
}
