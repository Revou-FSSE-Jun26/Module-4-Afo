"use client";

/**
 * `BoardView` — Requirements 5, 6, 7, 8, 9, 10, 11, 15, 16. Renders only;
 * owns the `BoardProvider` and the single `DndContext` for this Board
 * page, with all panel-toggle, drag-and-drop, and selected-Card state in
 * `useBoardViewController` (`frontend.md` Component Structure #6).
 */

import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
} from "@dnd-kit/core";
import {
  horizontalListSortingStrategy,
  SortableContext,
} from "@dnd-kit/sortable";
import { BoardProvider } from "../../context/BoardContext";
import { AddColumnForm } from "../board-column/AddColumnForm";
import { BoardColumn } from "../board-column/BoardColumn";
import { CardDetailView } from "../card-detail/CardDetailView";
import { BaseButton } from "../shared/BaseButton";
import { ErrorState } from "../shared/ErrorState";
import { LoadingState } from "../shared/LoadingState";
import { BoardFilterBar } from "./BoardFilterBar";
import { BoardHeader } from "./BoardHeader";
import { MemberPanel } from "./MemberPanel";
import { useBoardViewController } from "../../hooks/useBoardViewController";
import { getErrorMessage } from "../../utils/errorMessages";
import { canEditContent } from "../../utils/permissions";

export interface BoardViewProps {
  boardId: string;
}

/**
 * Droppable rects are measured once at drag start rather than on every
 * frame (`MeasuringStrategy.WhileDragging`, dnd-kit's default). Live
 * reordering here writes `dragPreviewColumns` on every `onDragOver`
 * (`useBoardViewController`), which reflows the Cards being measured —
 * with continuous re-measurement that reflow feeds straight back into
 * collision detection, which can flip `over` between two Columns and
 * re-trigger `onDragOver` within the same commit, exceeding React's
 * nested-update limit ("Maximum update depth exceeded") instead of
 * settling once the pointer stops moving.
 */
const measuringConfig = {
  droppable: { strategy: MeasuringStrategy.BeforeDragging },
};

export function BoardView({ boardId }: BoardViewProps) {
  return (
    <BoardProvider boardId={boardId}>
      <BoardViewContent />
    </BoardProvider>
  );
}

function BoardViewContent() {
  const {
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
    toggleMemberPanel,
    selectedCard,
    selectCard,
    closeCard,
    createColumn,
  } = useBoardViewController();

  if (isLoading) return <LoadingState message="Loading board..." />;
  if (error) return <ErrorState message={getErrorMessage(error)} onRetry={refetchBoard} />;

  return (
    <div className="flex flex-1 flex-col">
      <BoardHeader />
      <div className="flex items-center justify-end gap-2 border-b border-border px-4 py-2">
        <BoardFilterBar
          selection={filterSelection}
          onToggleMember={toggleFilterMember}
          onToggleDueDateOption={toggleFilterDueDateOption}
          onToggleLabel={toggleFilterLabel}
          onClear={clearFilters}
          activeFilterCount={activeFilterCount}
        />
        <BaseButton
          variant="secondary"
          onClick={toggleMemberPanel}
          data-testid="board-members-toggle-button"
        >
          {isMemberPanelOpen ? "Hide members" : "Members"}
        </BaseButton>
      </div>
      {isMemberPanelOpen && (
        <div className="border-b border-border px-4 py-4">
          <MemberPanel />
        </div>
      )}
      <DndContext
        sensors={sensors}
        autoScroll
        measuring={measuringConfig}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="flex flex-1 flex-col gap-4 overflow-x-auto p-4 md:flex-row">
          <SortableContext
            items={effectiveColumns.map((column) => column.id)}
            strategy={horizontalListSortingStrategy}
          >
            {renderColumns.map(({ column, cards, hasHiddenCards }) => (
              <BoardColumn
                key={column.id}
                column={column}
                cards={cards}
                hasHiddenCards={hasHiddenCards}
                onSelectCard={selectCard}
              />
            ))}
          </SortableContext>
          {canEditContent(myRole) && <AddColumnForm onCreate={createColumn} />}
        </div>
        <DragOverlay>
          {activeCard ? (
            <div className="rounded-md border border-border bg-background p-2 text-sm text-foreground shadow-lg">
              {activeCard.title}
            </div>
          ) : activeColumn ? (
            <div className="w-72 rounded-md border border-border bg-muted p-3 text-sm font-semibold text-foreground shadow-lg">
              {activeColumn.name}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      {selectedCard && (
        // `key` remounts the detail view when the selected card changes,
        // so a slower in-flight fetch for the previous card can't resolve
        // after the switch and overwrite the newly-selected card's state.
        <CardDetailView
          key={selectedCard.cardId}
          columnId={selectedCard.columnId}
          cardId={selectedCard.cardId}
          onClose={closeCard}
        />
      )}
    </div>
  );
}
