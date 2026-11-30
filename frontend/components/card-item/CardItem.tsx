"use client";

/**
 * `CardItem` — Requirements 9.1, 9.4, 10.5, 11, 12.9. Renders only; the
 * `useSortable` wiring and the quick-delete confirmation state live in
 * `useCardItem` (`frontend.md` Component Structure #6).
 *
 * Shows each assigned Label as a compact colored bar above the title
 * (a compact board-view Label style — color only, no name, so it stays
 * legible at this card's width), resolved from `BoardContext`'s `labels`
 * by `card.label_ids`. `CardDetailView` renders the same set as full
 * name+color chips instead, since it has room to.
 *
 * Shows the Assignee's initials as a small badge (Requirement 20.4),
 * resolved from `BoardContext`'s `members` by `card.assignee_id` — no
 * additional fetch, same pattern as the Label resolution above.
 *
 * The `transform`/`transition` inline style below is `useSortable`'s own
 * per-frame drag offset — there is no Tailwind class for a value computed
 * fresh every render, so this is the one standard exception to
 * `frontend.md` Styling Standards #1, the same way dnd-kit's own docs
 * apply it.
 */

import { CSS } from "@dnd-kit/utilities";
import { ConfirmDialog } from "../shared/ConfirmDialog";
import { StalenessBadge } from "./StalenessBadge";
import { useBoard, type BoardCardState } from "../../context/BoardContext";
import { useBoardDnd } from "../../hooks/useBoardDnd";
import { useCardItem } from "../../hooks/useCardItem";
import { canEditContent } from "../../utils/permissions";
import { LABEL_COLOR_CLASSES, type LabelColor } from "../../utils/labelColors";

/** First letter of up to the first two words of `name`, uppercased (e.g. "Ada Lovelace" -> "AL"). */
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

export interface CardItemProps {
  card: BoardCardState;
  columnId: string;
  onSelect: () => void;
}

export function CardItem({ card, columnId, onSelect }: CardItemProps) {
  const { myRole, labels, members } = useBoard();
  const { deleteCard } = useBoardDnd();
  const canEdit = canEditContent(myRole);
  const cardLabels = card.label_ids
    .map((labelId) => labels.find((label) => label.id === labelId))
    .filter((label): label is NonNullable<typeof label> => label != null);
  const assignee = card.assignee_id
    ? members.find((member) => member.user_id === card.assignee_id)
    : undefined;

  const {
    setNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
    isConfirmingDelete,
    requestDelete,
    cancelDelete,
    confirmDelete,
  } = useCardItem(card.id, columnId, canEdit, () => deleteCard(columnId, card.id));

  return (
    <div
      ref={setNodeRef}
      data-testid={`card-item-${card.id}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group flex items-start justify-between gap-2 rounded-md border border-border bg-background p-2 ${
        isDragging ? "opacity-40" : ""
      }`}
    >
      {canEdit && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Card: ${card.title}, press space to pick up`}
          data-testid={`card-drag-handle-${card.id}`}
          className="cursor-grab touch-none pt-0.5 text-muted-foreground hover:text-foreground"
        >
          ⠿
        </button>
      )}
      <button
        type="button"
        onClick={onSelect}
        data-testid={`card-open-button-${card.id}`}
        className="flex-1 text-left text-sm text-foreground"
      >
        {cardLabels.length > 0 && (
          <div className="mb-1 flex flex-wrap gap-1">
            {cardLabels.map((label) => (
              <span
                key={label.id}
                title={label.name}
                aria-label={label.name}
                className={`h-2 w-8 rounded-full ${LABEL_COLOR_CLASSES[label.color as LabelColor] ?? "bg-muted"}`}
              />
            ))}
          </div>
        )}
        <p>{card.title}</p>
        {card.due_date && (
          <p className="mt-0.5 text-[10px] text-muted-foreground">Due {card.due_date}</p>
        )}
        <div className="mt-1 flex items-center gap-2">
          <StalenessBadge
            isStale={card.is_stale}
            daysInColumn={card.days_in_column}
            testId={`card-stale-badge-${card.id}`}
          />
          {card.comment_count > 0 && (
            <span className="text-xs text-muted-foreground">{card.comment_count} comments</span>
          )}
          {assignee && (
            <span
              title={assignee.name}
              aria-label={`Assigned to ${assignee.name}`}
              data-testid={`card-assignee-badge-${card.id}`}
              className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground"
            >
              {getInitials(assignee.name)}
            </span>
          )}
        </div>
      </button>
      {canEdit && (
        <button
          type="button"
          onClick={requestDelete}
          aria-label={`Delete card: ${card.title}`}
          data-testid={`card-delete-button-${card.id}`}
          className="text-xs text-destructive opacity-0 hover:underline group-hover:opacity-100"
        >
          Delete
        </button>
      )}
      <ConfirmDialog
        isOpen={isConfirmingDelete}
        title="Delete card"
        message={`Delete "${card.title}"?`}
        confirmLabel="Delete"
        isDestructive
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
