"use client";

/**
 * `useCardLabelPicker` — Requirements 12.1-12.6.
 *
 * Backs the Trello-style Label popover (`CardLabelPicker`) opened from
 * the Card Detail View: toggling a Label on/off the current Card, and
 * creating/renaming/recoloring/deleting Board Labels — there is no
 * separate board-level Label management surface, per the user's own
 * request when this was redesigned (Label CRUD lives only here, in the
 * same place a Card is edited).
 *
 * Holds the popover's open/closed state (with outside-click/Escape-to-
 * close, the same pattern `useGlobalSearch` uses for its results panel),
 * a client-side name filter, and a two-view state machine — `"list"`
 * (toggle + search + per-Label edit/create entry points) and `"editor"`
 * (the name/color form for either an existing Label, identified by its
 * id, or a new one, identified by the sentinel `"new"`) — per
 * `frontend.md` Component Structure #6.
 */

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useBoard } from "../context/BoardContext";
import { useBoardDnd } from "./useBoardDnd";
import { ALLOWED_LABEL_COLORS, type LabelColor } from "../utils/labelColors";
import type { Label } from "../types/label";

export type CardLabelPickerView = "list" | "editor";

function validateName(name: string): string | undefined {
  if (!name.trim() || name.length > 50) return "Name must be 1-50 characters.";
  return undefined;
}

export interface UseCardLabelPickerResult {
  isOpen: boolean;
  toggle: () => void;
  close: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  search: string;
  setSearch: (value: string) => void;
  filteredLabels: Label[];
  isAssigned: (labelId: string) => boolean;
  toggleAssignment: (labelId: string) => void;
  view: CardLabelPickerView;
  editingLabelId: string | "new" | null;
  draftName: string;
  setDraftName: (name: string) => void;
  draftColor: LabelColor;
  setDraftColor: (color: LabelColor) => void;
  nameError: string | undefined;
  openEditorForLabel: (label: Label) => void;
  openEditorForNewLabel: () => void;
  backToList: () => void;
  handleSaveEditor: (event: FormEvent) => void;
  isConfirmingDelete: boolean;
  requestDeleteFromEditor: () => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
}

export function useCardLabelPicker(
  cardId: string,
  assignedLabelIds: string[]
): UseCardLabelPickerResult {
  const { labels } = useBoard();
  const { assignLabel, removeLabel, createLabel, updateLabel, deleteLabel } = useBoardDnd();

  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<CardLabelPickerView>("list");
  const [editingLabelId, setEditingLabelId] = useState<string | "new" | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftColor, setDraftColor] = useState<LabelColor>(ALLOWED_LABEL_COLORS[0]);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Outside-click/Escape closes the popover — the same pattern
  // `useGlobalSearch` uses for its results panel.
  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }
    function handleOutsideClick(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isOpen]);

  // Reset to the list view whenever the popover closes, by whatever
  // path, so reopening it never shows a stale editor/confirm state.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!isOpen) {
      setView("list");
      setEditingLabelId(null);
      setIsConfirmingDelete(false);
    }
  }, [isOpen]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const filteredLabels = labels.filter((label) =>
    label.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  function toggleAssignment(labelId: string) {
    if (assignedLabelIds.includes(labelId)) removeLabel(cardId, labelId);
    else assignLabel(cardId, labelId);
  }

  function openEditorForLabel(label: Label) {
    setEditingLabelId(label.id);
    setDraftName(label.name);
    setDraftColor((label.color as LabelColor) || ALLOWED_LABEL_COLORS[0]);
    setNameError(undefined);
    setView("editor");
  }

  function openEditorForNewLabel() {
    setEditingLabelId("new");
    setDraftName("");
    setDraftColor(ALLOWED_LABEL_COLORS[0]);
    setNameError(undefined);
    setView("editor");
  }

  function backToList() {
    setView("list");
    setEditingLabelId(null);
  }

  function handleSaveEditor(event: FormEvent) {
    event.preventDefault();
    const error = validateName(draftName);
    setNameError(error);
    if (error) return;

    if (editingLabelId === "new") {
      createLabel(draftName.trim(), draftColor);
    } else if (editingLabelId) {
      updateLabel(editingLabelId, draftName.trim(), draftColor);
    }
    backToList();
  }

  function confirmDelete() {
    if (editingLabelId && editingLabelId !== "new") deleteLabel(editingLabelId);
    setIsConfirmingDelete(false);
    backToList();
  }

  return {
    isOpen,
    toggle: () => setIsOpen((prev) => !prev),
    close: () => setIsOpen(false),
    containerRef,
    search,
    setSearch,
    filteredLabels,
    isAssigned: (labelId: string) => assignedLabelIds.includes(labelId),
    toggleAssignment,
    view,
    editingLabelId,
    draftName,
    setDraftName,
    draftColor,
    setDraftColor,
    nameError,
    openEditorForLabel,
    openEditorForNewLabel,
    backToList,
    handleSaveEditor,
    isConfirmingDelete,
    requestDeleteFromEditor: () => setIsConfirmingDelete(true),
    cancelDelete: () => setIsConfirmingDelete(false),
    confirmDelete,
  };
}
