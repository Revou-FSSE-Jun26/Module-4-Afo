"use client";

/**
 * `useBoardDnd` — Requirements 7, 8, 9, 10, 11, 12.
 *
 * Builds every Board-mutating function (Column CRUD and reorder, Card
 * CRUD and move, Label create/delete/assign/remove) on top of
 * `BoardContext`'s shared `columns`/`labels` state rather than owning
 * separate state of its own.
 *
 * Every mutation follows the same shape: snapshot the current state,
 * apply a pure optimistic transform from `utils/boardTransforms.ts`
 * immediately, call the matching backend endpoint, then either
 * reconcile the optimistic state with the confirmed response (success)
 * or revert to the snapshot and show an error Toast (failure —
 * Requirements 7.6, 8.3, 9.7, 10.3, 12.6). `reorderColumn` and
 * `moveCard` additionally re-fetch the Board on a `STALE_POSITION`
 * conflict, since only those two requests carry a `version` the backend
 * can reject as stale.
 *
 * `createColumn`/`createCard`/`createLabel` use a temp-client-id
 * placeholder (nothing from the server to show before it assigns a real
 * id, so a locally-generated id stands in until the response arrives) —
 * reconciled into the confirmed item on success via `applyConfirmed*`;
 * on failure the placeholder is simply removed.
 *
 * Drag gesture handling, `DndContext`, and keyboard controls live in
 * `BoardView` — this hook only exposes functions safe to call once a
 * drop/edit has actually happened; it has no cancel-detection logic of
 * its own (Requirement 11.5).
 */

import { useAuth } from "./useAuth";
import { useBoard, type BoardCardState, type BoardColumnState } from "../context/BoardContext";
import { useToast } from "../context/ToastContext";
import { apiRequest, ApiError } from "../utils/apiClient";
import {
  applyConfirmedCard,
  applyConfirmedColumn,
  applyConfirmedLabel,
  findCard,
  findColumn,
  optimisticallyAssignLabel,
  optimisticallyCreateCard,
  optimisticallyCreateColumn,
  optimisticallyCreateLabel,
  optimisticallyDeleteCard,
  optimisticallyDeleteColumn,
  optimisticallyDeleteLabel,
  optimisticallyMoveCard,
  optimisticallyRemoveLabel,
  optimisticallyRenameColumn,
  optimisticallyReorderColumn,
  optimisticallyUpdateCard,
  optimisticallyUpdateLabel,
  removeLabelFromAllCards,
} from "../utils/boardTransforms";
import { showErrorToast } from "../utils/errorMessages";
import type { Card } from "../types/card";
import type { Column } from "../types/column";
import type { Label } from "../types/label";

export interface UpdateCardPatch {
  title?: string;
  description?: string | null;
  due_date?: string | null;
  assignee_id?: string | null;
}

export interface UseBoardDndResult {
  reorderColumn: (columnId: string, targetPosition: number) => void;
  moveCard: (cardId: string, toColumnId: string, toPosition: number) => void;
  createColumn: (name: string) => void;
  renameColumn: (columnId: string, name: string) => void;
  deleteColumn: (columnId: string) => void;
  createCard: (
    columnId: string,
    title: string,
    description?: string | null,
    dueDate?: string | null
  ) => void;
  updateCard: (columnId: string, cardId: string, patch: UpdateCardPatch) => void;
  deleteCard: (columnId: string, cardId: string) => void;
  assignLabel: (cardId: string, labelId: string) => void;
  removeLabel: (cardId: string, labelId: string) => void;
  createLabel: (name: string, color: string) => void;
  updateLabel: (labelId: string, name: string, color: string) => void;
  deleteLabel: (labelId: string) => void;
}

/** Generates a client-only placeholder id for the temp-id/reconcile pattern used by `createColumn`/`createCard`/`createLabel`. */
function generateTempId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `temp-${Date.now()}-${Math.random()}`;
}

export function useBoardDnd(): UseBoardDndResult {
  const { token } = useAuth();
  const { boardId, columns, setColumns, labels, setLabels, refetchBoard } = useBoard();
  const { show } = useToast();

  /**
   * Shared failure handler: reverts via `revert()`, shows the mapped
   * error Toast, and — only when `refetchOnStale` is set (reorder/move,
   * the requests that carry a `version`) — re-fetches the Board on a
   * `STALE_POSITION` conflict to resync the locally-held version/order.
   */
  function handleFailure(
    err: ApiError,
    revert: () => void,
    { refetchOnStale = false }: { refetchOnStale?: boolean } = {}
  ) {
    revert();
    showErrorToast(show, err);
    if (refetchOnStale && err.code === "STALE_POSITION") {
      refetchBoard();
    }
  }

  function reorderColumn(columnId: string, targetPosition: number) {
    const previous = columns;
    const column = findColumn(previous, columnId);
    if (!column) return;
    const originalIndex = previous.findIndex((c) => c.id === columnId);

    setColumns((prev) => optimisticallyReorderColumn(prev, columnId, targetPosition));

    apiRequest<Column>(`/api/boards/${boardId}/columns/${columnId}/position`, {
      method: "PATCH",
      token,
      body: { target_position: targetPosition, version: column.version },
    })
      .then((updated) => setColumns((prev) => applyConfirmedColumn(prev, columnId, updated)))
      .catch((err: ApiError) =>
        handleFailure(
          err,
          // Revert within the latest state rather than overwriting the
          // whole list with a pre-request snapshot, which would also
          // discard any other mutation that already landed successfully.
          () => setColumns((prev) => optimisticallyReorderColumn(prev, columnId, originalIndex)),
          { refetchOnStale: true }
        )
      );
  }

  function moveCard(cardId: string, toColumnId: string, toPosition: number) {
    const previous = columns;
    const card = findCard(previous, cardId);
    if (!card) return;

    setColumns((prev) => optimisticallyMoveCard(prev, cardId, toColumnId, toPosition));

    apiRequest<Card>(`/api/boards/${boardId}/cards/${cardId}/move`, {
      method: "PATCH",
      token,
      body: {
        target_column_id: toColumnId,
        target_position: toPosition,
        version: card.version,
      },
    })
      .then((updated) => setColumns((prev) => applyConfirmedCard(prev, cardId, updated)))
      .catch((err: ApiError) =>
        handleFailure(err, () => setColumns(previous), { refetchOnStale: true })
      );
  }

  function createColumn(name: string) {
    const previous = columns;
    const tempId = generateTempId();
    const placeholder: BoardColumnState = {
      id: tempId,
      name,
      position: String(previous.length),
      version: 0,
      cards: [],
    };

    setColumns((prev) => optimisticallyCreateColumn(prev, placeholder));

    apiRequest<Column>(`/api/boards/${boardId}/columns`, {
      method: "POST",
      token,
      body: { name },
    })
      .then((created) => setColumns((prev) => applyConfirmedColumn(prev, tempId, created)))
      .catch((err: ApiError) => handleFailure(err, () => setColumns(previous)));
  }

  function renameColumn(columnId: string, name: string) {
    const previous = columns;
    setColumns((prev) => optimisticallyRenameColumn(prev, columnId, name));

    apiRequest<Column>(`/api/boards/${boardId}/columns/${columnId}`, {
      method: "PATCH",
      token,
      body: { name },
    })
      .then((updated) => setColumns((prev) => applyConfirmedColumn(prev, columnId, updated)))
      .catch((err: ApiError) => handleFailure(err, () => setColumns(previous)));
  }

  function deleteColumn(columnId: string) {
    const previous = columns;
    setColumns((prev) => optimisticallyDeleteColumn(prev, columnId));

    apiRequest<void>(`/api/boards/${boardId}/columns/${columnId}`, {
      method: "DELETE",
      token,
    }).catch((err: ApiError) => handleFailure(err, () => setColumns(previous)));
  }

  function createCard(
    columnId: string,
    title: string,
    description?: string | null,
    dueDate?: string | null
  ) {
    const previous = columns;
    const column = findColumn(previous, columnId);
    if (!column) return;

    const tempId = generateTempId();
    const placeholder: BoardCardState = {
      id: tempId,
      title,
      position: String(column.cards.length),
      version: 0,
      label_ids: [],
      is_stale: false,
      days_in_column: "0.00",
      comment_count: 0,
      due_date: dueDate ?? null,
      assignee_id: null,
    };

    setColumns((prev) => optimisticallyCreateCard(prev, columnId, placeholder));

    const body: Record<string, unknown> = { title };
    if (description !== undefined) body.description = description;
    if (dueDate !== undefined) body.due_date = dueDate;

    apiRequest<Card>(`/api/boards/${boardId}/columns/${columnId}/cards`, {
      method: "POST",
      token,
      body,
    })
      .then((created) => setColumns((prev) => applyConfirmedCard(prev, tempId, created)))
      .catch((err: ApiError) => handleFailure(err, () => setColumns(previous)));
  }

  function updateCard(columnId: string, cardId: string, patch: UpdateCardPatch) {
    const previous = columns;
    setColumns((prev) => optimisticallyUpdateCard(prev, columnId, cardId, patch));

    apiRequest<Card>(`/api/boards/${boardId}/columns/${columnId}/cards/${cardId}`, {
      method: "PATCH",
      token,
      body: patch,
    })
      .then((updated) => setColumns((prev) => applyConfirmedCard(prev, cardId, updated)))
      .catch((err: ApiError) => handleFailure(err, () => setColumns(previous)));
  }

  function deleteCard(columnId: string, cardId: string) {
    const previous = columns;
    setColumns((prev) => optimisticallyDeleteCard(prev, columnId, cardId));

    apiRequest<void>(`/api/boards/${boardId}/columns/${columnId}/cards/${cardId}`, {
      method: "DELETE",
      token,
    }).catch((err: ApiError) => handleFailure(err, () => setColumns(previous)));
  }

  function assignLabel(cardId: string, labelId: string) {
    const previous = columns;
    setColumns((prev) => optimisticallyAssignLabel(prev, cardId, labelId));

    // The response is the assigned Label, not the Card — nothing further
    // to apply on success beyond leaving the optimistic `label_ids` as
    // confirmed (see this function's note in the task description).
    apiRequest<Label>(`/api/boards/${boardId}/cards/${cardId}/labels`, {
      method: "POST",
      token,
      body: { label_id: labelId },
    }).catch((err: ApiError) => handleFailure(err, () => setColumns(previous)));
  }

  function removeLabel(cardId: string, labelId: string) {
    const previous = columns;
    setColumns((prev) => optimisticallyRemoveLabel(prev, cardId, labelId));

    apiRequest<void>(`/api/boards/${boardId}/cards/${cardId}/labels/${labelId}`, {
      method: "DELETE",
      token,
    }).catch((err: ApiError) => handleFailure(err, () => setColumns(previous)));
  }

  function createLabel(name: string, color: string) {
    const previous = labels;
    const tempId = generateTempId();
    const now = new Date().toISOString();
    const placeholder: Label = {
      id: tempId,
      board_id: boardId,
      name,
      color,
      created_at: now,
      updated_at: now,
    };

    setLabels((prev) => optimisticallyCreateLabel(prev, placeholder));

    apiRequest<Label>(`/api/boards/${boardId}/labels`, {
      method: "POST",
      token,
      body: { name, color },
    })
      .then((created) => setLabels((prev) => applyConfirmedLabel(prev, tempId, created)))
      .catch((err: ApiError) => handleFailure(err, () => setLabels(previous)));
  }

  function updateLabel(labelId: string, name: string, color: string) {
    const previous = labels;
    setLabels((prev) => optimisticallyUpdateLabel(prev, labelId, { name, color }));

    apiRequest<Label>(`/api/boards/${boardId}/labels/${labelId}`, {
      method: "PATCH",
      token,
      body: { name, color },
    })
      .then((updated) => setLabels((prev) => applyConfirmedLabel(prev, labelId, updated)))
      .catch((err: ApiError) => handleFailure(err, () => setLabels(previous)));
  }

  function deleteLabel(labelId: string) {
    const previousLabels = labels;
    const previousColumns = columns;

    setLabels((prev) => optimisticallyDeleteLabel(prev, labelId));
    setColumns((prev) => removeLabelFromAllCards(prev, labelId));

    apiRequest<void>(`/api/boards/${boardId}/labels/${labelId}`, {
      method: "DELETE",
      token,
    }).catch((err: ApiError) =>
      handleFailure(err, () => {
        setLabels(previousLabels);
        setColumns(previousColumns);
      })
    );
  }

  return {
    reorderColumn,
    moveCard,
    createColumn,
    renameColumn,
    deleteColumn,
    createCard,
    updateCard,
    deleteCard,
    assignLabel,
    removeLabel,
    createLabel,
    updateLabel,
    deleteLabel,
  };
}
