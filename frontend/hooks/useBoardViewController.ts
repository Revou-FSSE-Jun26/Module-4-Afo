"use client";

/**
 * `useBoardViewController` — Requirements 5, 6, 7, 8, 9, 10, 11, 15, 16.
 *
 * Holds everything `BoardView`'s content needs beyond `BoardHeader`/
 * `BoardColumn`/`CardItem`'s own hooks: the Member panel toggle, the
 * selected-Card (Card Detail View) state, and the single `DndContext`'s
 * sensors/handlers for this Board page, per `frontend.md` Component
 * Structure #6. There is no board-level Label panel: Label management
 * (create/rename/recolor/delete/assign) lives entirely in
 * `CardLabelPicker`, reachable only from the Card Detail View.
 *
 * Drag-and-drop state is split in two:
 * - `BoardContext`'s `columns` is the last-confirmed state, mutated only
 *   by `useBoardDnd`'s `reorderColumn`/`moveCard` (the functions that
 *   call the backend and revert on failure).
 * - `dragPreviewColumns` is a local, transient copy that renders the
 *   live cross-Column drop placeholder while a Card is dragged. It
 *   starts `null`, is populated by `onDragOver`, and is discarded —
 *   never written back into `BoardContext` — on every drag end/cancel,
 *   so `reorderColumn`/`moveCard`'s revert-on-failure snapshot (taken
 *   from `columns`) stays the true last-confirmed state instead of
 *   layering one optimistic update on another.
 *
 * Column reorder needs no such preview: a single-container
 * `SortableContext` already renders the insertion gap from `active`/
 * `over` alone, so only `onDragEnd` needs to run.
 *
 * Escape-to-cancel for pointer/touch drags (Requirement 11.5) has no
 * built-in dnd-kit support outside `KeyboardSensor` (which cancels on
 * Escape itself) — the `keydown` listener below covers the pointer/touch
 * case by clearing the preview and marking the gesture cancelled, so
 * `onDragEnd` sends no request once the sensor's own mouseup/touchend
 * fires.
 */

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useAuth } from "./useAuth";
import { useBoard, type BoardCardState, type BoardColumnState } from "../context/BoardContext";
import { useBoardDnd } from "./useBoardDnd";
import { useBoardFilters } from "./useBoardFilters";
import { findCard, findColumn, optimisticallyMoveCard } from "../utils/boardTransforms";
import type { BoardFilterSelection, DueDateFilterOption } from "../types/filters";
import type { Role } from "../types/membership";
import type { ApiError } from "../utils/apiClient";

export interface RenderColumn {
  column: BoardColumnState;
  cards: BoardCardState[];
  hasHiddenCards: boolean;
}

interface ActiveDrag {
  type: "column" | "card";
  id: string;
}

interface DragData {
  type: "column" | "card" | "column-dropzone";
  columnId?: string;
}

interface SelectedCard {
  columnId: string;
  cardId: string;
}

export interface UseBoardViewControllerResult {
  myRole: Role | null;
  isLoading: boolean;
  error: ApiError | null;
  refetchBoard: () => void;
  effectiveColumns: BoardColumnState[];
  renderColumns: RenderColumn[];
  filterSelection: BoardFilterSelection;
  toggleFilterMember: (memberId: string) => void;
  toggleFilterDueDateOption: (option: DueDateFilterOption) => void;
  toggleFilterLabel: (labelId: string) => void;
  clearFilters: () => void;
  activeFilterCount: number;
  sensors: ReturnType<typeof useSensors>;
  activeCard: ReturnType<typeof findCard>;
  activeColumn: ReturnType<typeof findColumn>;
  handleDragStart: (event: DragStartEvent) => void;
  handleDragOver: (event: DragOverEvent) => void;
  handleDragEnd: (event: DragEndEvent) => void;
  handleDragCancel: () => void;
  isMemberPanelOpen: boolean;
  toggleMemberPanel: () => void;
  selectedCard: SelectedCard | null;
  selectCard: (columnId: string, cardId: string) => void;
  closeCard: () => void;
  createColumn: (name: string) => void;
}

function resolveCardDropTarget(
  activeId: string,
  overId: string,
  overData: DragData | undefined,
  previewColumns: BoardColumnState[]
): { columnId: string; index: number } | null {
  if (!overData) return null;

  // `previewColumns` may already hold the active Card inside its current
  // drop target (written by the last `onDragOver`), so every index/length
  // below is computed over the Column's *other* Cards — the same
  // "siblings" the backend validates `target_position` against — to avoid
  // double-counting the active Card against itself.
  if (overData.type === "card") {
    const columnId = overData.columnId;
    if (!columnId) return null;
    const column = findColumn(previewColumns, columnId);
    if (!column) return null;
    const siblings = column.cards.filter((card) => card.id !== activeId);
    const index = siblings.findIndex((card) => card.id === overId);
    return { columnId, index: index === -1 ? siblings.length : index };
  }

  if (overData.type === "column-dropzone" || overData.type === "column") {
    const columnId = overData.columnId ?? overId;
    const column = findColumn(previewColumns, columnId);
    if (!column) return null;
    const siblings = column.cards.filter((card) => card.id !== activeId);
    return { columnId, index: siblings.length };
  }

  return null;
}

export function useBoardViewController(): UseBoardViewControllerResult {
  const { columns, myRole, isLoading, error, refetchBoard } = useBoard();
  const { user } = useAuth();
  const { createColumn, reorderColumn, moveCard } = useBoardDnd();
  const {
    selection: filterSelection,
    toggleMember: toggleFilterMember,
    toggleDueDateOption: toggleFilterDueDateOption,
    toggleLabel: toggleFilterLabel,
    clearAll: clearFilters,
    isCardVisible,
    activeFilterCount,
  } = useBoardFilters(user?.id ?? null);
  const searchParams = useSearchParams();

  const [isMemberPanelOpen, setIsMemberPanelOpen] = useState(false);
  const [dragPreviewColumns, setDragPreviewColumns] = useState<BoardColumnState[] | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [selectedCard, setSelectedCard] = useState<SelectedCard | null>(null);
  const dragStartSnapshotRef = useRef<BoardColumnState[] | null>(null);
  const isCancelledRef = useRef(false);
  const appliedCardIdRef = useRef<string | null>(null);

  // Opens the Card Detail View for a `?card=<id>` query param (set by
  // Search Result navigation, Requirement 23.4) once the Board's Columns/
  // Cards have loaded. Tracks the last-*applied* card id (not just
  // "has this ever run") so it still fires for a *new* `?card=` value
  // arriving while already mounted on this same Board page — Next.js
  // App Router doesn't remount this page for a query-only navigation on
  // the same `[boardId]` segment (e.g. searching for, or opening a My
  // Tasks entry for, a different Card while already viewing this Board),
  // so a one-shot "ran once" ref would otherwise never reopen for it.
  // Dismissing the Card Detail View still doesn't reopen the same id.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (isLoading) return;

    const cardId = searchParams.get("card");
    if (!cardId || cardId === appliedCardIdRef.current) return;

    const column = columns.find((col) => col.cards.some((card) => card.id === cardId));
    if (column) {
      appliedCardIdRef.current = cardId;
      setSelectedCard({ columnId: column.id, cardId });
    }
  }, [isLoading, columns, searchParams]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Escape-to-cancel for pointer/touch drags (Requirement 11.5); the
  // KeyboardSensor already cancels on Escape on its own.
  useEffect(() => {
    if (!activeDrag) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        isCancelledRef.current = true;
        setDragPreviewColumns(null);
        setActiveDrag(null);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [activeDrag]);

  const effectiveColumns = dragPreviewColumns ?? columns;
  // Filtered per-Column cards for rendering only (R24.6, 24.7, 24.10) —
  // `effectiveColumns` itself stays unfiltered since drag computations
  // (`resolveCardDropTarget`, `activeCard`/`activeColumn`) need every Card.
  const renderColumns: RenderColumn[] = effectiveColumns.map((column) => {
    const cards = column.cards.filter(isCardVisible);
    return { column, cards, hasHiddenCards: column.cards.length > 0 && cards.length === 0 };
  });

  function handleDragStart(event: DragStartEvent) {
    isCancelledRef.current = false;
    dragStartSnapshotRef.current = columns;
    const data = event.active.data.current as DragData | undefined;
    if (data?.type === "column" || data?.type === "card") {
      setActiveDrag({ type: data.type, id: String(event.active.id) });
    }
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;

    const activeData = active.data.current as DragData | undefined;
    if (activeData?.type !== "card") return; // Column reorder only needs onDragEnd.

    const target = resolveCardDropTarget(
      String(active.id),
      String(over.id),
      over.data.current as DragData | undefined,
      dragPreviewColumns ?? columns
    );
    if (!target) return;

    setDragPreviewColumns((prev) =>
      optimisticallyMoveCard(prev ?? columns, String(active.id), target.columnId, target.index)
    );
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    const wasCancelled = isCancelledRef.current;
    const snapshot = dragStartSnapshotRef.current ?? columns;
    const latestPreview = dragPreviewColumns;

    setDragPreviewColumns(null);
    setActiveDrag(null);
    dragStartSnapshotRef.current = null;

    if (wasCancelled || !over) return;

    const activeData = active.data.current as DragData | undefined;
    if (!activeData) return;

    if (activeData.type === "column") {
      const orderedIds = snapshot.map((column) => column.id);
      const fromIndex = orderedIds.indexOf(String(active.id));
      const toIndex = orderedIds.indexOf(String(over.id));
      if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;
      reorderColumn(String(active.id), toIndex);
      return;
    }

    const target = resolveCardDropTarget(
      String(active.id),
      String(over.id),
      over.data.current as DragData | undefined,
      latestPreview ?? snapshot
    );
    if (!target) return;
    moveCard(String(active.id), target.columnId, target.index);
  }

  function handleDragCancel() {
    setDragPreviewColumns(null);
    setActiveDrag(null);
    dragStartSnapshotRef.current = null;
  }

  const activeCard = activeDrag?.type === "card" ? findCard(effectiveColumns, activeDrag.id) : undefined;
  const activeColumn =
    activeDrag?.type === "column" ? findColumn(effectiveColumns, activeDrag.id) : undefined;

  return {
    myRole,
    isLoading,
    error,
    refetchBoard,
    effectiveColumns,
    renderColumns,
    filterSelection,
    toggleFilterMember,
    toggleFilterDueDateOption,
    toggleFilterLabel,
    clearFilters,
    activeFilterCount,
    sensors,
    activeCard,
    activeColumn,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    handleDragCancel,
    isMemberPanelOpen,
    toggleMemberPanel: () => setIsMemberPanelOpen((prev) => !prev),
    selectedCard,
    selectCard: (columnId, cardId) => setSelectedCard({ columnId, cardId }),
    closeCard: () => setSelectedCard(null),
    createColumn,
  };
}
