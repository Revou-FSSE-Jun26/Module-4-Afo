"use client";

/**
 * `BoardHeader` — Requirement 5. Renders only; the rename-form state,
 * delete-confirmation state, and both mutations live in `useBoardSettings`
 * (`frontend.md` Component Structure #6).
 */

import { BaseButton } from "../shared/BaseButton";
import { BaseInput } from "../shared/BaseInput";
import { ConfirmDialog } from "../shared/ConfirmDialog";
import { useBoard } from "../../context/BoardContext";
import { useBoardSettings } from "../../hooks/useBoardSettings";
import { canEditBoard } from "../../utils/permissions";

export function BoardHeader() {
  const { myRole } = useBoard();
  const canEdit = canEditBoard(myRole);
  const {
    confirmedName,
    isEditing,
    name,
    setName,
    fieldError,
    isSaving,
    startEditing,
    cancelEditing,
    handleSubmitRename,
    isConfirmingDelete,
    requestDelete,
    cancelDelete,
    isDeleting,
    handleConfirmDelete,
  } = useBoardSettings();

  return (
    <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-4">
      {isEditing ? (
        <form onSubmit={handleSubmitRename} className="flex flex-1 items-start gap-2">
          <div className="flex-1">
            <BaseInput
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              error={fieldError}
              data-testid="board-rename-input"
            />
          </div>
          <BaseButton type="submit" disabled={isSaving} data-testid="board-rename-save-button">
            {isSaving ? "Saving..." : "Save"}
          </BaseButton>
          <BaseButton
            type="button"
            variant="secondary"
            onClick={cancelEditing}
            data-testid="board-rename-cancel-button"
          >
            Cancel
          </BaseButton>
        </form>
      ) : (
        <h1 className="text-xl font-semibold text-foreground">{confirmedName}</h1>
      )}

      {canEdit && !isEditing && (
        <div className="flex gap-2">
          <BaseButton
            variant="secondary"
            onClick={startEditing}
            data-testid="board-rename-button"
          >
            Rename
          </BaseButton>
          <BaseButton
            variant="destructive"
            onClick={requestDelete}
            data-testid="board-delete-button"
          >
            Delete
          </BaseButton>
        </div>
      )}

      <ConfirmDialog
        isOpen={isConfirmingDelete}
        title="Delete board"
        message={`Delete "${confirmedName}"? This cannot be undone.`}
        confirmLabel={isDeleting ? "Deleting..." : "Delete"}
        isDestructive
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
