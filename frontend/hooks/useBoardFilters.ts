"use client";

/**
 * `useBoardFilters` — Requirement 24. Pure, client-only Board Filtering
 * state: never calls `apiRequest`, never writes back into `BoardContext`.
 * Instantiated once by `useBoardViewController` and naturally reset every
 * time `BoardView` remounts for a different `boardId` (R24.9).
 *
 * `isCardVisible` combines the three categories with AND-across/OR-within
 * (R24.5): a category with no selected options imposes no constraint.
 */

import { useState } from "react";
import type { BoardCardState } from "../context/BoardContext";
import { getLocalDateString } from "../utils/dateUtils";
import {
  ASSIGNED_TO_ME_ID,
  UNASSIGNED_MEMBER_ID,
  type BoardFilterSelection,
  type DueDateFilterOption,
} from "../types/filters";

export interface UseBoardFiltersResult {
  selection: BoardFilterSelection;
  toggleMember: (memberId: string) => void;
  toggleDueDateOption: (option: DueDateFilterOption) => void;
  toggleLabel: (labelId: string) => void;
  clearAll: () => void;
  isCardVisible: (card: BoardCardState) => boolean;
  activeFilterCount: number;
}

function toggleInSet<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

function matchesMember(
  card: BoardCardState,
  memberIds: Set<string>,
  currentUserId: string | null
): boolean {
  for (const id of memberIds) {
    if (id === UNASSIGNED_MEMBER_ID && card.assignee_id === null) return true;
    if (id === ASSIGNED_TO_ME_ID && currentUserId !== null && card.assignee_id === currentUserId) {
      return true;
    }
    if (id !== UNASSIGNED_MEMBER_ID && id !== ASSIGNED_TO_ME_ID && card.assignee_id === id) {
      return true;
    }
  }
  return false;
}

function matchesDueDate(
  dueDate: string | null,
  options: Set<DueDateFilterOption>,
  today: string,
  weekFromToday: string
): boolean {
  if (dueDate === null) return options.has("no_due_date");

  for (const option of options) {
    if (option === "overdue" && dueDate < today) return true;
    if (option === "due_today" && dueDate === today) return true;
    if (option === "due_this_week" && dueDate >= today && dueDate <= weekFromToday) return true;
  }
  return false;
}

export function useBoardFilters(currentUserId: string | null): UseBoardFiltersResult {
  const [selection, setSelection] = useState<BoardFilterSelection>({
    memberIds: new Set(),
    dueDateOptions: new Set(),
    labelIds: new Set(),
  });

  function toggleMember(memberId: string) {
    setSelection((prev) => ({ ...prev, memberIds: toggleInSet(prev.memberIds, memberId) }));
  }

  function toggleDueDateOption(option: DueDateFilterOption) {
    setSelection((prev) => ({
      ...prev,
      dueDateOptions: toggleInSet(prev.dueDateOptions, option),
    }));
  }

  function toggleLabel(labelId: string) {
    setSelection((prev) => ({ ...prev, labelIds: toggleInSet(prev.labelIds, labelId) }));
  }

  function clearAll() {
    setSelection({ memberIds: new Set(), dueDateOptions: new Set(), labelIds: new Set() });
  }

  function isCardVisible(card: BoardCardState): boolean {
    const now = new Date();
    const today = getLocalDateString(now);
    const weekFromNow = new Date(now);
    weekFromNow.setDate(weekFromNow.getDate() + 7);
    const weekFromToday = getLocalDateString(weekFromNow);

    const memberMatch =
      selection.memberIds.size === 0 || matchesMember(card, selection.memberIds, currentUserId);
    const dueDateMatch =
      selection.dueDateOptions.size === 0 ||
      matchesDueDate(card.due_date, selection.dueDateOptions, today, weekFromToday);
    const labelMatch =
      selection.labelIds.size === 0 || card.label_ids.some((id) => selection.labelIds.has(id));

    return memberMatch && dueDateMatch && labelMatch;
  }

  const activeFilterCount =
    selection.memberIds.size + selection.dueDateOptions.size + selection.labelIds.size;

  return {
    selection,
    toggleMember,
    toggleDueDateOption,
    toggleLabel,
    clearAll,
    isCardVisible,
    activeFilterCount,
  };
}
