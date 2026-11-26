/**
 * Pure Board state transforms used by `useBoardDnd` (Task 1.13).
 *
 * Every function here is a plain `(state, ...) => newState` transform
 * with no API calls and no React — this is what lets Task 1.14's
 * Property 1 test (optimistic rollback) exercise the optimistic-apply
 * step directly without mocking `fetch`/Context: applying one of the
 * `optimisticallyX` transforms and then reverting to the snapshot taken
 * beforehand must always reproduce the exact prior state.
 *
 * Naming convention: `optimisticallyX` transforms apply an update whose
 * real (server-confirmed) field values aren't known yet (new ids,
 * positions, versions); `applyConfirmedX` transforms merge a server
 * response's confirmed fields onto a matching item, identified by
 * `matchId` — which is either that item's existing id (rename/reorder/
 * update) or a temp client-side id being reconciled into its real id
 * (create). See design.md's "`BoardContext` and `useBoardDnd` —
 * Optimistic Updates" section for the overall revert-on-failure pattern
 * these are composed into.
 */

import type { BoardCardState, BoardColumnState } from "../context/BoardContext";
import type { Card } from "../types/card";
import type { Column } from "../types/column";
import type { Label } from "../types/label";

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

/** Finds a Column by id, or `undefined` if it isn't present. */
export function findColumn(
  columns: BoardColumnState[],
  columnId: string
): BoardColumnState | undefined {
  return columns.find((column) => column.id === columnId);
}

/** Finds a Card by id across every Column, or `undefined` if it isn't present. */
export function findCard(
  columns: BoardColumnState[],
  cardId: string
): BoardCardState | undefined {
  for (const column of columns) {
    const card = column.cards.find((c) => c.id === cardId);
    if (card) return card;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Column transforms
// ---------------------------------------------------------------------------

/** Moves the Column with `columnId` to array index `targetPosition` (clamped in range). Requirement 8.1. */
export function optimisticallyReorderColumn(
  columns: BoardColumnState[],
  columnId: string,
  targetPosition: number
): BoardColumnState[] {
  const index = columns.findIndex((column) => column.id === columnId);
  if (index === -1) return columns;

  const next = [...columns];
  const [moved] = next.splice(index, 1);
  const clamped = Math.max(0, Math.min(targetPosition, next.length));
  next.splice(clamped, 0, moved);
  return next;
}

/** Appends `placeholder` (a temp-id Column) to the end of the list. Requirement 7.1. */
export function optimisticallyCreateColumn(
  columns: BoardColumnState[],
  placeholder: BoardColumnState
): BoardColumnState[] {
  return [...columns, placeholder];
}

/** Renames the Column with `columnId` in place. Requirement 7.2. */
export function optimisticallyRenameColumn(
  columns: BoardColumnState[],
  columnId: string,
  name: string
): BoardColumnState[] {
  return columns.map((column) => (column.id === columnId ? { ...column, name } : column));
}

/** Removes the Column with `columnId`. Requirement 7.3 (applied after the confirmation prompt, by the caller). */
export function optimisticallyDeleteColumn(
  columns: BoardColumnState[],
  columnId: string
): BoardColumnState[] {
  return columns.filter((column) => column.id !== columnId);
}

/** Extracts the fields a `ColumnResponseSchema` can confirm onto a `BoardColumnState` (not `board_id`/timestamps — `BoardColumnState` doesn't carry those). */
function confirmedColumnFields(
  confirmed: Column
): Pick<BoardColumnState, "id" | "name" | "position" | "version"> {
  return {
    id: confirmed.id,
    name: confirmed.name,
    position: confirmed.position,
    version: confirmed.version,
  };
}

/**
 * Merges a confirmed `Column` response onto the Column currently
 * identified by `matchId` (its existing id for rename/reorder, or a temp
 * client-side id being reconciled into `confirmed.id` for create). The
 * Column's `cards` are left untouched.
 */
export function applyConfirmedColumn(
  columns: BoardColumnState[],
  matchId: string,
  confirmed: Column
): BoardColumnState[] {
  return columns.map((column) =>
    column.id === matchId ? { ...column, ...confirmedColumnFields(confirmed) } : column
  );
}

// ---------------------------------------------------------------------------
// Card transforms
// ---------------------------------------------------------------------------

/** Removes the Card with `cardId` from whichever Column currently holds it, then inserts it into `toColumnId` at `toPosition` (clamped). Requirement 10.1. */
export function optimisticallyMoveCard(
  columns: BoardColumnState[],
  cardId: string,
  toColumnId: string,
  toPosition: number
): BoardColumnState[] {
  const card = findCard(columns, cardId);
  if (!card) return columns;

  const withoutCard = columns.map((column) => ({
    ...column,
    cards: column.cards.filter((c) => c.id !== cardId),
  }));

  return withoutCard.map((column) => {
    if (column.id !== toColumnId) return column;
    const cards = [...column.cards];
    const clamped = Math.max(0, Math.min(toPosition, cards.length));
    cards.splice(clamped, 0, card);
    return { ...column, cards };
  });
}

/** Appends `placeholder` (a temp-id Card) to the end of `columnId`'s Cards. Requirement 9.1. */
export function optimisticallyCreateCard(
  columns: BoardColumnState[],
  columnId: string,
  placeholder: BoardCardState
): BoardColumnState[] {
  return columns.map((column) =>
    column.id === columnId ? { ...column, cards: [...column.cards, placeholder] } : column
  );
}

/** Merges `patch` onto the Card with `cardId` within `columnId`. Requirement 9.3. */
export function optimisticallyUpdateCard(
  columns: BoardColumnState[],
  columnId: string,
  cardId: string,
  patch: Partial<Pick<BoardCardState, "title">> & {
    description?: string | null;
    due_date?: string | null;
    assignee_id?: string | null;
  }
): BoardColumnState[] {
  return columns.map((column) =>
    column.id !== columnId
      ? column
      : {
          ...column,
          cards: column.cards.map((card) => (card.id === cardId ? { ...card, ...patch } : card)),
        }
  );
}

/** Removes the Card with `cardId` from `columnId`. Requirement 9.4 (applied after the confirmation prompt, by the caller). */
export function optimisticallyDeleteCard(
  columns: BoardColumnState[],
  columnId: string,
  cardId: string
): BoardColumnState[] {
  return columns.map((column) =>
    column.id !== columnId
      ? column
      : { ...column, cards: column.cards.filter((card) => card.id !== cardId) }
  );
}

/** Extracts the fields a `CardResponseSchema` can confirm onto a `BoardCardState`. */
function confirmedCardFields(
  confirmed: Card
): Pick<
  BoardCardState,
  | "id"
  | "title"
  | "position"
  | "version"
  | "label_ids"
  | "is_stale"
  | "days_in_column"
  | "comment_count"
  | "due_date"
  | "assignee_id"
> {
  return {
    id: confirmed.id,
    title: confirmed.title,
    position: confirmed.position,
    version: confirmed.version,
    label_ids: confirmed.label_ids,
    is_stale: confirmed.is_stale,
    days_in_column: confirmed.days_in_column,
    comment_count: confirmed.comment_count,
    due_date: confirmed.due_date,
    assignee_id: confirmed.assignee_id,
  };
}

/**
 * Merges a confirmed `Card` response onto the Card currently identified
 * by `matchId` (its existing id for update/move, or a temp client-side id
 * being reconciled into `confirmed.id` for create), wherever it
 * currently sits (the Column it's already in — `optimisticallyMoveCard`
 * is what actually relocates a Card between Columns, not this function).
 */
export function applyConfirmedCard(
  columns: BoardColumnState[],
  matchId: string,
  confirmed: Card
): BoardColumnState[] {
  return columns.map((column) => ({
    ...column,
    cards: column.cards.map((card) =>
      card.id === matchId ? { ...card, ...confirmedCardFields(confirmed) } : card
    ),
  }));
}

// ---------------------------------------------------------------------------
// Label transforms
// ---------------------------------------------------------------------------

/** Adds `labelId` to the Card `cardId`'s `label_ids`, wherever that Card currently sits, if not already present. Requirement 12.3. */
export function optimisticallyAssignLabel(
  columns: BoardColumnState[],
  cardId: string,
  labelId: string
): BoardColumnState[] {
  return columns.map((column) => ({
    ...column,
    cards: column.cards.map((card) =>
      card.id === cardId && !card.label_ids.includes(labelId)
        ? { ...card, label_ids: [...card.label_ids, labelId] }
        : card
    ),
  }));
}

/** Removes `labelId` from the Card `cardId`'s `label_ids`. Requirement 12.3. */
export function optimisticallyRemoveLabel(
  columns: BoardColumnState[],
  cardId: string,
  labelId: string
): BoardColumnState[] {
  return columns.map((column) => ({
    ...column,
    cards: column.cards.map((card) =>
      card.id === cardId
        ? { ...card, label_ids: card.label_ids.filter((id) => id !== labelId) }
        : card
    ),
  }));
}

/** Removes `labelId` from every Card's `label_ids`, across every Column. Requirement 12.2's "and from every Card currently displaying it". */
export function removeLabelFromAllCards(
  columns: BoardColumnState[],
  labelId: string
): BoardColumnState[] {
  return columns.map((column) => ({
    ...column,
    cards: column.cards.map((card) =>
      card.label_ids.includes(labelId)
        ? { ...card, label_ids: card.label_ids.filter((id) => id !== labelId) }
        : card
    ),
  }));
}

/** Appends `placeholder` (a temp-id Label) to the Board's available Label list. Requirement 12.1. */
export function optimisticallyCreateLabel(labels: Label[], placeholder: Label): Label[] {
  return [...labels, placeholder];
}

/** Removes the Label with `labelId` from the Board's available Label list. Requirement 12.2 (applied after the confirmation prompt, by the caller). */
export function optimisticallyDeleteLabel(labels: Label[], labelId: string): Label[] {
  return labels.filter((label) => label.id !== labelId);
}

/** Merges a confirmed `Label` response onto the Label currently identified by `matchId` (a temp client-side id being reconciled into `confirmed.id`, for create; or the Label's own id, for rename/recolor). */
export function applyConfirmedLabel(labels: Label[], matchId: string, confirmed: Label): Label[] {
  return labels.map((label) => (label.id === matchId ? { ...label, ...confirmed } : label));
}

/** Merges `patch` (name and/or color) onto the Label with `labelId` in place. Requirement 12 (rename/recolor an existing Label). */
export function optimisticallyUpdateLabel(
  labels: Label[],
  labelId: string,
  patch: Partial<Pick<Label, "name" | "color">>
): Label[] {
  return labels.map((label) => (label.id === labelId ? { ...label, ...patch } : label));
}
