"use client";

/**
 * `BoardColumn` — Requirements 7.2, 7.3, 7.4, 7.5, 7.7, 8.4, 9.1, 11. Renders
 * only; the rename-form, add-card-form, delete-confirmation state, and the
 * `useSortable`/`useDroppable` wiring live in `useBoardColumn`
 * (`frontend.md` Component Structure #6).
 *
 * See `CardItem`'s doc comment for why `transform`/`transition` are
 * inline styles rather than Tailwind classes.
 *
 * The drag `transform`/`transition` (dnd-kit, inline style) and the Hover
 * Zoom Effect (Requirement 7.7, Tailwind `hover:scale-*`) both target the
 * CSS `transform` property, so they're split across two nested elements —
 * inline style always wins over a class for the same property on the same
 * element, which would otherwise silently cancel the hover scale every
 * time `useSortable` reports its resting (non-dragging) transform.
 */

import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { BaseButton } from "../shared/BaseButton";
import { BaseInput } from "../shared/BaseInput";
import { ConfirmDialog } from "../shared/ConfirmDialog";
import { CardItem } from "../card-item/CardItem";
import { useBoard, type BoardCardState, type BoardColumnState } from "../../context/BoardContext";
import { useBoardColumn } from "../../hooks/useBoardColumn";
import { useBoardDnd } from "../../hooks/useBoardDnd";
import { canEditContent } from "../../utils/permissions";

export interface BoardColumnProps {
  column: BoardColumnState;
  /** Filtered Cards to render (Requirement 24.6) — `column.cards` itself stays the full, unfiltered list (used by `useBoardColumn`/`useBoardDnd` for position math). */
  cards: BoardCardState[];
  /** `true` when `column` has Cards but every one of them is hidden by the current Active Filters (Requirement 24.7). */
  hasHiddenCards: boolean;
  onSelectCard: (columnId: string, cardId: string) => void;
}

export function BoardColumn({ column, cards, hasHiddenCards, onSelectCard }: BoardColumnProps) {
  const { myRole } = useBoard();
  const { renameColumn, deleteColumn, createCard } = useBoardDnd();
  const canEdit = canEditContent(myRole);

  const {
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
    cancelRename,
    handleSubmitRename,
    isConfirmingDelete,
    requestDelete,
    cancelDelete,
    confirmDelete,
    cardTitle,
    setCardTitle,
    cardTitleError,
    handleSubmitCard,
  } = useBoardColumn(column, canEdit, {
    onRename: (nextName) => renameColumn(column.id, nextName),
    onDelete: () => deleteColumn(column.id),
    onCreateCard: (title) => createCard(column.id, title),
  });

  return (
    <div
      ref={setSortableNodeRef}
      data-testid={`column-${column.id}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`w-full shrink-0 md:w-72 ${isDragging ? "opacity-40" : ""}`}
    >
      <div
        className={`flex flex-col gap-3 rounded-md border border-border bg-muted/40 p-3 ${
          isDragging ? "" : "scale-100 transition-transform duration-200 ease-out hover:scale-[1.02]"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          {canEdit && !isEditingName && (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Column: ${column.name}, press space to pick up`}
              data-testid={`column-drag-handle-${column.id}`}
              className="cursor-grab touch-none text-muted-foreground hover:text-foreground"
            >
              ⠿
            </button>
          )}
          {isEditingName ? (
            <form onSubmit={handleSubmitRename} className="flex flex-1 items-start gap-2">
              <div className="flex-1">
                <BaseInput
                  autoFocus
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  error={nameError}
                  data-testid={`column-rename-input-${column.id}`}
                />
              </div>
              <BaseButton type="submit" data-testid={`column-rename-save-button-${column.id}`}>
                Save
              </BaseButton>
              <BaseButton
                type="button"
                variant="secondary"
                onClick={cancelRename}
                data-testid={`column-rename-cancel-button-${column.id}`}
              >
                Cancel
              </BaseButton>
            </form>
          ) : (
            <h3 className="text-sm font-semibold text-foreground">{column.name}</h3>
          )}
          {canEdit && !isEditingName && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={startRename}
                data-testid={`column-rename-button-${column.id}`}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Rename
              </button>
              <button
                type="button"
                onClick={requestDelete}
                data-testid={`column-delete-button-${column.id}`}
                className="text-xs text-destructive hover:underline"
              >
                Delete
              </button>
            </div>
          )}
        </div>

        <div ref={setDropZoneNodeRef} className="flex min-h-4 flex-col gap-2">
          <SortableContext items={cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
            {cards.map((card) => (
              <CardItem
                key={card.id}
                card={card}
                columnId={column.id}
                onSelect={() => onSelectCard(column.id, card.id)}
              />
            ))}
          </SortableContext>
          {hasHiddenCards && (
            <p
              data-testid={`column-filtered-empty-${column.id}`}
              className="px-1 py-2 text-xs text-muted-foreground"
            >
              No cards match the current filters.
            </p>
          )}
        </div>

        {canEdit && (
          <form onSubmit={handleSubmitCard} className="flex flex-col gap-2">
            <BaseInput
              placeholder="Add a card"
              value={cardTitle}
              onChange={(event) => setCardTitle(event.target.value)}
              error={cardTitleError}
              data-testid={`column-add-card-input-${column.id}`}
            />
            <BaseButton
              type="submit"
              variant="secondary"
              data-testid={`column-add-card-submit-button-${column.id}`}
            >
              Add card
            </BaseButton>
          </form>
        )}

        <ConfirmDialog
          isOpen={isConfirmingDelete}
          title="Delete column"
          message={`Delete "${column.name}"? Its cards will also be deleted.`}
          confirmLabel="Delete"
          isDestructive
          onConfirm={confirmDelete}
          onCancel={cancelDelete}
        />
      </div>
    </div>
  );
}
