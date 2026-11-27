"use client";

/**
 * `CardCommentThread` — Requirement 13. Renders only; the comment-body
 * field, author-name lookup, and delete-confirmation state live in
 * `useCardCommentThread` (`frontend.md` Component Structure #6).
 */

import { BaseButton } from "../shared/BaseButton";
import { ConfirmDialog } from "../shared/ConfirmDialog";
import { useAuth } from "../../hooks/useAuth";
import { useBoard } from "../../context/BoardContext";
import { useCardCommentThread } from "../../hooks/useCardCommentThread";
import { canEditContent } from "../../utils/permissions";
import type { Comment } from "../../types/comment";

export interface CardCommentThreadProps {
  comments: Comment[];
  onAddComment: (body: string) => void;
  onDeleteComment: (commentId: string) => void;
}

export function CardCommentThread({
  comments,
  onAddComment,
  onDeleteComment,
}: CardCommentThreadProps) {
  const { user } = useAuth();
  const { myRole } = useBoard();
  const canAdd = canEditContent(myRole);
  const {
    body,
    setBody,
    handleSubmit,
    authorName,
    deleteTarget,
    requestDelete,
    cancelDelete,
    confirmDelete,
    canSubmit,
  } = useCardCommentThread({ onAddComment, onDeleteComment });

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-foreground">Comments ({comments.length})</h3>
      <ul className="flex flex-col gap-2">
        {comments.map((comment) => {
          const canDelete = comment.author_id === user?.id || myRole === "owner";
          return (
            <li
              key={comment.id}
              data-testid={`comment-item-${comment.id}`}
              className="rounded-md border border-border p-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground">
                  {authorName(comment.author_id)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {new Date(comment.created_at).toLocaleString()}
                </span>
              </div>
              <p className="mt-1 text-sm text-foreground">{comment.body}</p>
              {canDelete && (
                <button
                  type="button"
                  onClick={() => requestDelete(comment)}
                  data-testid={`comment-delete-button-${comment.id}`}
                  className="mt-1 text-xs text-destructive hover:underline"
                >
                  Delete
                </button>
              )}
            </li>
          );
        })}
        {comments.length === 0 && (
          <li className="text-xs text-muted-foreground">No comments yet.</li>
        )}
      </ul>
      {canAdd && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={2}
            placeholder="Add a comment"
            data-testid="comment-input"
            className="rounded-md border border-border px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          <BaseButton
            type="submit"
            disabled={!canSubmit}
            className="self-end"
            data-testid="comment-submit-button"
          >
            Comment
          </BaseButton>
        </form>
      )}
      <ConfirmDialog
        isOpen={deleteTarget !== null}
        title="Delete comment"
        message="Delete this comment?"
        confirmLabel="Delete"
        isDestructive
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
