"use client";

/**
 * `CardDetailView` — Requirements 9.2-9.6, 15, 17.3. Renders only; the
 * edit-mode toggle, field drafts/validation, and delete-confirmation state
 * live in `useCardDetailForm` (`frontend.md` Component Structure #6).
 *
 * Shows the Card's title, description, due date, Labels, comment count,
 * and Staleness Indicator (R9.2); editable for `owner`/`member` (title,
 * description, due date — R9.3), read-only with no edit/delete controls
 * for `viewer` (R9.5).
 *
 * Labels: every Role sees the Card's assigned Labels as colored chips;
 * `owner`/`member` additionally get the `CardLabelPicker` popover (Task
 * 2.10, redesigned per the user's own request) to toggle a Label on/off
 * the Card and to create/rename/recolor/delete Board Labels — there is
 * no separate board-level Label management surface. The Comment thread
 * (`CardCommentThread`, Task 2.11) and Attachment list
 * (`CardAttachmentList`, Task 2.12) both render from this component's
 * own `useCardDetail` call.
 *
 * The assigned-Label set shown/toggled here is read from `BoardContext`'s
 * `columns` (via `findCard`), not from `useCardDetail`'s own `card.label_ids`
 * — `assignLabel`/`removeLabel` (`useBoardDnd`) only ever mutate
 * `BoardContext`, which `useCardDetail`'s separate single-Card fetch has
 * no way to observe, so reading `card.label_ids` here would silently
 * never reflect a toggle made through this same view. `useCardDetail`'s
 * `card` is still the source for every other field (title/description/
 * due_date/staleness), none of which `useBoardDnd`'s Label mutations
 * touch.
 */

import { BaseBadge } from "../shared/BaseBadge";
import { BaseButton } from "../shared/BaseButton";
import { BaseInput } from "../shared/BaseInput";
import { BaseModal } from "../shared/BaseModal";
import { ConfirmDialog } from "../shared/ConfirmDialog";
import { ErrorState } from "../shared/ErrorState";
import { LoadingState } from "../shared/LoadingState";
import { AssigneePicker } from "./AssigneePicker";
import { CardAttachmentList } from "./CardAttachmentList";
import { CardCommentThread } from "./CardCommentThread";
import { CardLabelPicker } from "./CardLabelPicker";
import { StalenessBadge } from "../card-item/StalenessBadge";
import { useBoard } from "../../context/BoardContext";
import { useBoardDnd } from "../../hooks/useBoardDnd";
import { useCardDetail } from "../../hooks/useCardDetail";
import { useCardDetailForm } from "../../hooks/useCardDetailForm";
import { findCard } from "../../utils/boardTransforms";
import { getErrorMessage } from "../../utils/errorMessages";
import { canEditContent } from "../../utils/permissions";
import type { LabelColor } from "../../utils/labelColors";

export interface CardDetailViewProps {
  columnId: string;
  cardId: string;
  onClose: () => void;
}

export function CardDetailView({ columnId, cardId, onClose }: CardDetailViewProps) {
  const { myRole, labels, columns } = useBoard();
  const { updateCard, deleteCard } = useBoardDnd();
  const {
    card,
    comments,
    attachments,
    isLoading,
    error,
    isUploadingAttachment,
    addComment,
    deleteComment,
    addAttachment,
    deleteAttachment,
  } = useCardDetail(columnId, cardId);
  const canEdit = canEditContent(myRole);
  // Live `label_ids` from `BoardContext`, not `card.label_ids` — see this file's doc comment.
  const assignedLabelIds = (card && findCard(columns, card.id)?.label_ids) ?? card?.label_ids ?? [];

  const {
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
    cancelEditing,
    handleSubmit,
    isConfirmingDelete,
    requestDelete,
    cancelDelete,
    confirmDelete,
  } = useCardDetailForm(
    card,
    (patch) => updateCard(columnId, cardId, patch),
    () => {
      deleteCard(columnId, cardId);
      onClose();
    }
  );

  return (
    <BaseModal
      isOpen
      onClose={onClose}
      title={!isEditing ? card?.title : undefined}
      testId="card-detail-dialog"
      closeTestId="card-detail-close-button"
      titleTestId="card-detail-title"
    >
      {isLoading && <LoadingState message="Loading card..." />}
      {error && <ErrorState message={getErrorMessage(error)} />}
      {card && !isLoading && !error && (
        <div className="flex flex-col gap-4">
          {isEditing ? (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <BaseInput
                label="Title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                error={titleError}
                data-testid="card-detail-title-input"
              />
              <div className="flex flex-col gap-1">
                <label htmlFor="card-description" className="text-sm font-medium text-foreground">
                  Description
                </label>
                <textarea
                  id="card-description"
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  data-testid="card-detail-description-input"
                  className={`rounded-md border px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    descriptionError ? "border-destructive" : "border-border"
                  }`}
                />
                {descriptionError && <p className="text-sm text-destructive">{descriptionError}</p>}
              </div>
              <BaseInput
                label="Due date"
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                data-testid="card-detail-due-date-input"
              />
              <div className="flex justify-end gap-2">
                <BaseButton
                  type="button"
                  variant="secondary"
                  onClick={cancelEditing}
                  data-testid="card-detail-cancel-button"
                >
                  Cancel
                </BaseButton>
                <BaseButton type="submit" data-testid="card-detail-save-button">
                  Save
                </BaseButton>
              </div>
            </form>
          ) : (
            <>
              <StalenessBadge isStale={card.is_stale} daysInColumn={card.days_in_column} />
              {card.description && (
                <p
                  data-testid="card-detail-description"
                  className="whitespace-pre-wrap text-sm text-foreground"
                >
                  {card.description}
                </p>
              )}
              {card.due_date && <p className="text-sm text-muted-foreground">Due {card.due_date}</p>}
              <AssigneePicker columnId={columnId} cardId={card.id} canEdit={canEdit} />
              {assignedLabelIds.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {assignedLabelIds.map((labelId) => {
                    const label = labels.find((l) => l.id === labelId);
                    return label ? (
                      <BaseBadge key={labelId} color={label.color as LabelColor}>
                        {label.name}
                      </BaseBadge>
                    ) : null;
                  })}
                </div>
              )}
              {canEdit && <CardLabelPicker cardId={card.id} assignedLabelIds={assignedLabelIds} />}
              <CardCommentThread
                comments={comments}
                onAddComment={addComment}
                onDeleteComment={deleteComment}
              />
              <CardAttachmentList
                attachments={attachments}
                isUploading={isUploadingAttachment}
                onAddAttachment={addAttachment}
                onDeleteAttachment={deleteAttachment}
              />
              {canEdit && (
                <div className="flex justify-end gap-2">
                  <BaseButton
                    variant="secondary"
                    onClick={startEditing}
                    data-testid="card-detail-edit-button"
                  >
                    Edit
                  </BaseButton>
                  <BaseButton
                    variant="destructive"
                    onClick={requestDelete}
                    data-testid="card-detail-delete-button"
                  >
                    Delete
                  </BaseButton>
                </div>
              )}
            </>
          )}
        </div>
      )}
      <ConfirmDialog
        isOpen={isConfirmingDelete}
        title="Delete card"
        message={`Delete "${card?.title ?? ""}"?`}
        confirmLabel="Delete"
        isDestructive
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </BaseModal>
  );
}
