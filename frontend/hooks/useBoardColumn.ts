"use client";

/**
 * `useBoardColumn` — Requirements 7.2, 7.3, 7.4, 7.5, 8.4, 9.1, 11.
 *
 * Holds `BoardColumn`'s rename-form state, add-card-form state, and
 * delete-confirmation state, and wraps the `useSortable`/`useDroppable`
 * wiring dnd-kit needs for this Column's drag handle and its empty-column
 * drop zone (so a Card can be dropped into a Column with no Cards yet),
 * per `frontend.md` Component Structure #6.
 *
 * `canEdit` is passed in rather than derived here, keeping the Role
 * predicate call itself at the component per design.md's convention
 * (`frontend.md` Component Structure #6's rendering-decision exception).
 */

import { useState, type FormEvent } from "react";
import { useDroppable } from "@dnd-kit/core";
import { useSortable } from "@dnd-kit/sortable";
import type { BoardColumnState } from "../context/BoardContext";

export interface UseBoardColumnArgs {
  onRename: (name: string) => void;
  onDelete: () => void;
  onCreateCard: (title: string) => void;
}

export interface UseBoardColumnResult {
  // Drag handle (column reorder)
  setSortableNodeRef: (node: HTMLElement | null) => void;
  attributes: ReturnType<typeof useSortable>["attributes"];
  listeners: ReturnType<typeof useSortable>["listeners"];
  transform: ReturnType<typeof useSortable>["transform"];
  transition: ReturnType<typeof useSortable>["transition"];
  isDragging: boolean;
  // Empty-column drop zone
  setDropZoneNodeRef: (node: HTMLElement | null) => void;
  // Rename form
  isEditingName: boolean;
  name: string;
  setName: (name: string) => void;
  nameError: string | undefined;
  startRename: () => void;
  cancelRename: () => void;
  handleSubmitRename: (event: FormEvent) => void;
  // Delete confirmation
  isConfirmingDelete: boolean;
  requestDelete: () => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
  // Add-card form
  cardTitle: string;
  setCardTitle: (title: string) => void;
  cardTitleError: string | undefined;
  handleSubmitCard: (event: FormEvent) => void;
}

/** Distinct from `column.id` (the Column's own sortable id) so dnd-kit can tell "drop on the column's empty area" apart from "drop on the Column handle itself". */
export function columnDropZoneId(columnId: string): string {
  return `column-dropzone:${columnId}`;
}

function validateColumnName(name: string): string | undefined {
  if (!name.trim() || name.length > 255) return "Name must be 1-255 characters.";
  return undefined;
}

function validateCardTitle(title: string): string | undefined {
  if (!title.trim() || title.length > 255) return "Title must be 1-255 characters.";
  return undefined;
}

export function useBoardColumn(
  column: BoardColumnState,
  canEdit: boolean,
  { onRename, onDelete, onCreateCard }: UseBoardColumnArgs
): UseBoardColumnResult {
  const [isEditingName, setIsEditingName] = useState(false);
  const [name, setName] = useState(column.name);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const [cardTitle, setCardTitle] = useState("");
  const [cardTitleError, setCardTitleError] = useState<string | undefined>(undefined);

  const {
    attributes,
    listeners,
    setNodeRef: setSortableNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: column.id,
    disabled: !canEdit,
    data: { type: "column" },
  });
  const { setNodeRef: setDropZoneNodeRef } = useDroppable({
    id: columnDropZoneId(column.id),
    data: { type: "column-dropzone", columnId: column.id },
  });

  function startRename() {
    setName(column.name);
    setNameError(undefined);
    setIsEditingName(true);
  }

  function handleSubmitRename(event: FormEvent) {
    event.preventDefault();
    const error = validateColumnName(name);
    setNameError(error);
    if (error) return;

    onRename(name.trim());
    setIsEditingName(false);
  }

  function handleSubmitCard(event: FormEvent) {
    event.preventDefault();
    const error = validateCardTitle(cardTitle);
    setCardTitleError(error);
    if (error) return;

    onCreateCard(cardTitle.trim());
    setCardTitle("");
    setCardTitleError(undefined);
  }

  function confirmDelete() {
    onDelete();
    setIsConfirmingDelete(false);
  }

  return {
    setSortableNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
    setDropZoneNodeRef,
    isEditingName,
    name,
    setName,
    nameError,
    startRename,
    cancelRename: () => setIsEditingName(false),
    handleSubmitRename,
    isConfirmingDelete,
    requestDelete: () => setIsConfirmingDelete(true),
    cancelDelete: () => setIsConfirmingDelete(false),
    confirmDelete,
    cardTitle,
    setCardTitle,
    cardTitleError,
    handleSubmitCard,
  };
}
