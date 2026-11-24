"use client";

/**
 * `useCardDetailForm` — Requirements 9.2-9.6, 17.3.
 *
 * Editing/deleting goes through `useBoardDnd`'s `updateCard`/`deleteCard`
 * (Task 1.13) rather than `useCardDetail`, per Task 1.15's note that
 * `BoardContext` stays the single source of truth for a Card's fields —
 * this hook takes `onSave`/`onDelete` callbacks bound to those mutations
 * rather than calling `useBoardDnd` itself, so it stays agnostic of where
 * the card/column ids come from.
 *
 * Holds `CardDetailView`'s edit-mode toggle, title/description/due-date
 * drafts (seeded from `card` whenever a fresh fetch arrives and the User
 * isn't mid-edit), field validation, and delete-confirmation state, per
 * `frontend.md` Component Structure #6.
 */

import { useEffect, useState, type FormEvent } from "react";
import type { Card } from "../types/card";

export interface CardEditPatch {
  title: string;
  description: string | null;
  due_date: string | null;
}

export interface UseCardDetailFormResult {
  isEditing: boolean;
  title: string;
  setTitle: (title: string) => void;
  description: string;
  setDescription: (description: string) => void;
  dueDate: string;
  setDueDate: (dueDate: string) => void;
  titleError: string | undefined;
  descriptionError: string | undefined;
  startEditing: () => void;
  cancelEditing: () => void;
  handleSubmit: (event: FormEvent) => void;
  isConfirmingDelete: boolean;
  requestDelete: () => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
}

function validateTitle(title: string): string | undefined {
  if (!title || title.length > 255) return "Title must be 1-255 characters.";
  return undefined;
}

function validateDescription(description: string): string | undefined {
  if (description.length > 10000) return "Description must be at most 10,000 characters.";
  return undefined;
}

export function useCardDetailForm(
  card: Card | null,
  onSave: (patch: CardEditPatch) => void,
  onDelete: () => void
): UseCardDetailFormResult {
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [titleError, setTitleError] = useState<string | undefined>(undefined);
  const [descriptionError, setDescriptionError] = useState<string | undefined>(undefined);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (card && !isEditing) {
      setTitle(card.title);
      setDescription(card.description ?? "");
      setDueDate(card.due_date ?? "");
    }
  }, [card, isEditing]);
  /* eslint-enable react-hooks/set-state-in-effect */

  function startEditing() {
    setTitleError(undefined);
    setDescriptionError(undefined);
    setIsEditing(true);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const nextTitleError = validateTitle(title);
    const nextDescriptionError = validateDescription(description);
    setTitleError(nextTitleError);
    setDescriptionError(nextDescriptionError);
    if (nextTitleError || nextDescriptionError) return;

    onSave({
      title,
      description: description || null,
      due_date: dueDate || null,
    });
    setIsEditing(false);
  }

  function confirmDelete() {
    onDelete();
    setIsConfirmingDelete(false);
  }

  return {
    isEditing,
    title,
    setTitle,
    description,
    setDescription,
    dueDate,
    setDueDate,
    titleError,
    descriptionError,
    startEditing,
    cancelEditing: () => setIsEditing(false),
    handleSubmit,
    isConfirmingDelete,
    requestDelete: () => setIsConfirmingDelete(true),
    cancelDelete: () => setIsConfirmingDelete(false),
    confirmDelete,
  };
}
