"use client";

/**
 * `useCardAssigneePicker` — Requirements 20.1-20.3.
 *
 * Reads the Card's current Assignee from `BoardContext`'s live `columns`
 * (not a separate Card fetch — `updateCard`/`useBoardDnd` only ever
 * mutates `BoardContext`, same rationale as `CardDetailView`'s own Label
 * set) and the Board's member list (`BoardContext.members`, fetched
 * alongside the Board detail — no extra request here), and applies an
 * assignment/unassignment through the same optimistic-update/revert
 * `updateCard` call every other Card field edit already uses.
 */

import { useBoard } from "../context/BoardContext";
import { useBoardDnd } from "./useBoardDnd";
import { findCard } from "../utils/boardTransforms";
import type { Membership } from "../types/membership";

export interface UseCardAssigneePickerResult {
  members: Membership[];
  assigneeId: string | null;
  setAssignee: (userId: string) => void;
}

export function useCardAssigneePicker(
  columnId: string,
  cardId: string
): UseCardAssigneePickerResult {
  const { columns, members } = useBoard();
  const { updateCard } = useBoardDnd();

  const assigneeId = findCard(columns, cardId)?.assignee_id ?? null;

  function setAssignee(userId: string) {
    updateCard(columnId, cardId, { assignee_id: userId === "" ? null : userId });
  }

  return { members, assigneeId, setAssignee };
}
