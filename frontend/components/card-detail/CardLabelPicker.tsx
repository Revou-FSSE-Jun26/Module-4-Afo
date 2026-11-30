"use client";

/**
 * `CardLabelPicker` — Requirements 12.1-12.6. A Label-picker popover,
 * opened from the Card Detail View, that both toggles a Label on/off the
 * current Card and creates/renames/recolors/deletes Board Labels — there
 * is no separate board-level Label management surface; Label CRUD lives
 * only here, in the same place a Card is edited, per the user's own
 * request when this was redesigned. All state lives in
 * `useCardLabelPicker` (`frontend.md` Component Structure #6).
 */

import { BaseButton } from "../shared/BaseButton";
import { BaseInput } from "../shared/BaseInput";
import { ConfirmDialog } from "../shared/ConfirmDialog";
import { useCardLabelPicker } from "../../hooks/useCardLabelPicker";
import { ALLOWED_LABEL_COLORS, LABEL_COLOR_CLASSES, type LabelColor } from "../../utils/labelColors";

export interface CardLabelPickerProps {
  cardId: string;
  assignedLabelIds: string[];
}

export function CardLabelPicker({ cardId, assignedLabelIds }: CardLabelPickerProps) {
  const {
    isOpen,
    toggle,
    close,
    containerRef,
    search,
    setSearch,
    filteredLabels,
    isAssigned,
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
    requestDeleteFromEditor,
    cancelDelete,
    confirmDelete,
  } = useCardLabelPicker(cardId, assignedLabelIds);

  return (
    <div ref={containerRef} className="relative inline-block">
      <BaseButton
        type="button"
        variant="secondary"
        onClick={toggle}
        data-testid="label-picker-trigger-button"
      >
        Labels
      </BaseButton>

      {isOpen && (
        <div className="absolute left-0 z-50 mt-2 w-72 rounded-md border border-border bg-background p-3 shadow-lg">
          {view === "list" ? (
            <>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">Labels</h3>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close"
                  className="text-muted-foreground hover:text-foreground"
                >
                  ×
                </button>
              </div>

              <BaseInput
                placeholder="Search labels..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                data-testid="label-picker-search-input"
              />

              <ul className="mt-3 flex max-h-64 flex-col gap-2 overflow-y-auto">
                {filteredLabels.map((label) => (
                  <li key={label.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isAssigned(label.id)}
                      onChange={() => toggleAssignment(label.id)}
                      aria-label={`Toggle label: ${label.name}`}
                      data-testid={`label-toggle-${label.id}`}
                      className="h-4 w-4 shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() => toggleAssignment(label.id)}
                      className={`h-8 flex-1 rounded-md px-3 text-left text-sm font-medium text-foreground ${
                        LABEL_COLOR_CLASSES[label.color as LabelColor] ?? "bg-muted"
                      }`}
                    >
                      {label.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditorForLabel(label)}
                      aria-label={`Edit label: ${label.name}`}
                      data-testid={`label-edit-button-${label.id}`}
                      className="shrink-0 px-1 text-muted-foreground hover:text-foreground"
                    >
                      ✎
                    </button>
                  </li>
                ))}
                {filteredLabels.length === 0 && (
                  <li className="text-xs text-muted-foreground">No labels found.</li>
                )}
              </ul>

              <BaseButton
                type="button"
                variant="secondary"
                onClick={openEditorForNewLabel}
                className="mt-3 w-full"
                data-testid="label-create-button"
              >
                Create a new label
              </BaseButton>
            </>
          ) : (
            <form onSubmit={handleSaveEditor} className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={backToList}
                  aria-label="Back to label list"
                  className="text-muted-foreground hover:text-foreground"
                >
                  ←
                </button>
                <h3 className="text-sm font-semibold text-foreground">
                  {editingLabelId === "new" ? "Create label" : "Edit label"}
                </h3>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close"
                  className="text-muted-foreground hover:text-foreground"
                >
                  ×
                </button>
              </div>

              <div
                className={`flex h-10 items-center rounded-md px-3 text-sm font-medium text-foreground ${LABEL_COLOR_CLASSES[draftColor]}`}
              >
                {draftName || "Label preview"}
              </div>

              <BaseInput
                label="Name"
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                error={nameError}
                data-testid="label-editor-name-input"
              />

              <div>
                <p className="mb-1 text-sm font-medium text-foreground">Select a color</p>
                <div className="grid grid-cols-4 gap-2">
                  {ALLOWED_LABEL_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setDraftColor(color)}
                      aria-label={`Color: ${color}`}
                      aria-pressed={draftColor === color}
                      data-testid={`label-editor-color-${color}`}
                      className={`h-8 rounded-md ${LABEL_COLOR_CLASSES[color]} ${
                        draftColor === color ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                {editingLabelId !== "new" ? (
                  <BaseButton
                    type="button"
                    variant="destructive"
                    onClick={requestDeleteFromEditor}
                    data-testid="label-editor-delete-button"
                  >
                    Delete
                  </BaseButton>
                ) : (
                  <span />
                )}
                <BaseButton type="submit" data-testid="label-editor-save-button">
                  {editingLabelId === "new" ? "Create" : "Save"}
                </BaseButton>
              </div>
            </form>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={isConfirmingDelete}
        title="Delete label"
        message="Delete this label? It will be removed from every card."
        confirmLabel="Delete"
        isDestructive
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
