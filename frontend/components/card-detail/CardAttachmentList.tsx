"use client";

/**
 * `CardAttachmentList` — Requirement 14. Renders only; uploader-name
 * lookup, file validation, the file input ref, and delete-confirmation
 * state live in `useCardAttachmentList` (`frontend.md` Component
 * Structure #6). `attachments`/`isUploading`/`onAddAttachment`/
 * `onDeleteAttachment` come from `CardDetailView`'s single `useCardDetail`
 * call, same reasoning as `CardCommentThread`.
 */

import { BaseButton } from "../shared/BaseButton";
import { ConfirmDialog } from "../shared/ConfirmDialog";
import { useBoard } from "../../context/BoardContext";
import { useCardAttachmentList } from "../../hooks/useCardAttachmentList";
import { canEditContent } from "../../utils/permissions";
import type { Attachment } from "../../types/attachment";

export interface CardAttachmentListProps {
  attachments: Attachment[];
  isUploading: boolean;
  onAddAttachment: (file: File, filename?: string) => void;
  onDeleteAttachment: (attachmentId: string) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function CardAttachmentList({
  attachments,
  isUploading,
  onAddAttachment,
  onDeleteAttachment,
}: CardAttachmentListProps) {
  const { myRole } = useBoard();
  const canEdit = canEditContent(myRole);
  const {
    fileInputRef,
    fileError,
    handleFileChange,
    triggerFileSelect,
    uploaderName,
    deleteTarget,
    requestDelete,
    cancelDelete,
    confirmDelete,
  } = useCardAttachmentList({ onAddAttachment, onDeleteAttachment });

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-foreground">Attachments ({attachments.length})</h3>
      <ul className="flex flex-col gap-2">
        {attachments.map((attachment) => (
          <li
            key={attachment.id}
            data-testid={`attachment-item-${attachment.id}`}
            className="flex items-center justify-between gap-2 rounded-md border border-border p-2"
          >
            <div>
              <p className="text-sm text-foreground">{attachment.filename}</p>
              <p className="text-xs text-muted-foreground">
                {formatFileSize(attachment.file_size_bytes)} · {uploaderName(attachment.uploaded_by)}
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => requestDelete(attachment)}
                data-testid={`attachment-delete-button-${attachment.id}`}
                className="text-xs text-destructive hover:underline"
              >
                Delete
              </button>
            )}
          </li>
        ))}
        {attachments.length === 0 && (
          <li className="text-xs text-muted-foreground">No attachments yet.</li>
        )}
      </ul>
      {canEdit && (
        <div className="flex flex-col gap-2">
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileChange}
            data-testid="attachment-file-input"
            className="hidden"
          />
          <BaseButton
            type="button"
            variant="secondary"
            disabled={isUploading}
            onClick={triggerFileSelect}
            className="self-start"
            data-testid="attachment-upload-button"
          >
            {isUploading ? "Uploading..." : "Add attachment"}
          </BaseButton>
          {fileError && (
            <p data-testid="attachment-upload-error" className="text-sm text-destructive">
              {fileError}
            </p>
          )}
        </div>
      )}
      <ConfirmDialog
        isOpen={deleteTarget !== null}
        title="Delete attachment"
        message={`Delete "${deleteTarget?.filename ?? ""}"?`}
        confirmLabel="Delete"
        isDestructive
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
