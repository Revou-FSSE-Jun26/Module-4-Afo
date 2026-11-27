"use client";

/**
 * `useBoardSettings` — Requirement 5.
 *
 * Rename/delete are owner-only (5.2) and aren't part of `useBoardDnd`
 * (Task 1.13 scopes that hook to Board content, not the Board resource
 * itself), so this hook calls the Board's own endpoints directly. Since
 * `BoardContext` exposes no `board` setter, the confirmed name is held
 * locally (seeded from `board.name` whenever a fresh fetch arrives and the
 * User isn't mid-edit) rather than written back into the Context.
 *
 * Holds `BoardHeader`'s rename-form state, delete-confirmation state, and
 * both mutations, per `frontend.md` Component Structure #6.
 */

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./useAuth";
import { useBoard } from "../context/BoardContext";
import { useBoardSummary } from "../context/BoardSummaryContext";
import { useToast } from "../context/ToastContext";
import { apiRequest, ApiError } from "../utils/apiClient";
import { showErrorToast } from "../utils/errorMessages";
import type { Board } from "../types/board";

export interface UseBoardSettingsResult {
  confirmedName: string;
  isEditing: boolean;
  name: string;
  setName: (name: string) => void;
  fieldError: string | undefined;
  isSaving: boolean;
  startEditing: () => void;
  cancelEditing: () => void;
  handleSubmitRename: (event: FormEvent) => void;
  isConfirmingDelete: boolean;
  requestDelete: () => void;
  cancelDelete: () => void;
  isDeleting: boolean;
  handleConfirmDelete: () => void;
}

export function useBoardSettings(): UseBoardSettingsResult {
  const { token } = useAuth();
  const { boardId, board } = useBoard();
  const { upsertBoard, removeBoard } = useBoardSummary();
  const { show } = useToast();
  const router = useRouter();

  const [confirmedName, setConfirmedName] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Seeds `confirmedName` from `BoardContext`'s `board` only when `board`
  // itself changes (initial load, navigating to a different Board) — not
  // on every `isEditing` transition. `BoardContext` exposes no setter, so
  // it's never updated by this hook's own rename PATCH; re-running this
  // on `isEditing` flipping false (right after a successful rename sets
  // `confirmedName` to the new name directly, below) would immediately
  // overwrite it back to the stale pre-rename `board.name`.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (board) setConfirmedName(board.name);
  }, [board]);
  /* eslint-enable react-hooks/set-state-in-effect */

  function startEditing() {
    setName(confirmedName);
    setFieldError(undefined);
    setIsEditing(true);
  }

  async function handleSubmitRename(event: FormEvent) {
    event.preventDefault();

    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 100) {
      setFieldError("Name must be 1-100 characters.");
      return;
    }

    setFieldError(undefined);
    setIsSaving(true);
    try {
      const updated = await apiRequest<Board>(`/api/boards/${boardId}`, {
        method: "PATCH",
        token,
        body: { name: trimmed },
      });
      setConfirmedName(updated.name);
      setIsEditing(false);
      upsertBoard(updated); // Requirement 22.7: keep the Sidebar's list in sync
    } catch (err) {
      showErrorToast(show, err as ApiError);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleConfirmDelete() {
    setIsDeleting(true);
    try {
      await apiRequest<void>(`/api/boards/${boardId}`, { method: "DELETE", token });
      removeBoard(boardId); // Requirement 22.7: keep the Sidebar's list in sync
      router.push("/");
    } catch (err) {
      showErrorToast(show, err as ApiError);
      setIsDeleting(false);
      setIsConfirmingDelete(false);
    }
  }

  return {
    confirmedName,
    isEditing,
    name,
    setName,
    fieldError,
    isSaving,
    startEditing,
    cancelEditing: () => setIsEditing(false),
    handleSubmitRename,
    isConfirmingDelete,
    requestDelete: () => setIsConfirmingDelete(true),
    cancelDelete: () => setIsConfirmingDelete(false),
    isDeleting,
    handleConfirmDelete,
  };
}
