"use client";

/**
 * `useCardItem` — Requirements 9.1, 9.4, 10.5, 11.
 *
 * Wraps the `useSortable` wiring for this Card's drag handle (disabled for
 * the `viewer` Role per R10.5) and the quick-delete confirmation state,
 * independent of the Card Detail View's own edit/delete controls (Task
 * 2.9). Holds `CardItem`'s logic per `frontend.md` Component Structure #6.
 *
 * `canEdit` is passed in rather than derived here, keeping the Role
 * predicate call itself at the component per design.md's convention.
 */

import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";

export interface UseCardItemResult {
  setNodeRef: (node: HTMLElement | null) => void;
  attributes: ReturnType<typeof useSortable>["attributes"];
  listeners: ReturnType<typeof useSortable>["listeners"];
  transform: ReturnType<typeof useSortable>["transform"];
  transition: ReturnType<typeof useSortable>["transition"];
  isDragging: boolean;
  isConfirmingDelete: boolean;
  requestDelete: () => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
}

export function useCardItem(
  cardId: string,
  columnId: string,
  canEdit: boolean,
  onDelete: () => void
): UseCardItemResult {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: cardId,
    disabled: !canEdit,
    data: { type: "card", columnId },
  });

  function confirmDelete() {
    onDelete();
    setIsConfirmingDelete(false);
  }

  return {
    setNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
    isConfirmingDelete,
    requestDelete: () => setIsConfirmingDelete(true),
    cancelDelete: () => setIsConfirmingDelete(false),
    confirmDelete,
  };
}
