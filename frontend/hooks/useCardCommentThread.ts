"use client";

/**
 * `useCardCommentThread` — Requirement 13.
 *
 * `CommentResponseSchema` has no author name field (only `author_id`), so
 * author names are resolved against a small local fetch of the Board's
 * member list — the same `GET .../members` call `useBoardMembers` makes,
 * duplicated here rather than hoisted into `BoardContext` (Task 1.11
 * intentionally scopes that Context to Board content, not Membership).
 *
 * Holds `CardCommentThread`'s comment-body field, member-name lookup, and
 * delete-confirmation state, per `frontend.md` Component Structure #6.
 * `comments`/`onAddComment`/`onDeleteComment` are still passed down from
 * `CardDetailView`'s single `useCardDetail` call rather than fetched again
 * here, so there's one fetch for the Card itself, not two.
 */

import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "./useAuth";
import { useBoard } from "../context/BoardContext";
import { apiRequest } from "../utils/apiClient";
import type { Comment } from "../types/comment";
import type { Membership } from "../types/membership";

export interface UseCardCommentThreadResult {
  body: string;
  setBody: (body: string) => void;
  handleSubmit: (event: FormEvent) => void;
  authorName: (authorId: string) => string;
  deleteTarget: Comment | null;
  requestDelete: (comment: Comment) => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
  canSubmit: boolean;
}

function isValidBody(body: string): boolean {
  const trimmed = body.trim();
  return trimmed.length > 0 && body.length <= 2000;
}

export interface UseCardCommentThreadArgs {
  onAddComment: (body: string) => void;
  onDeleteComment: (commentId: string) => void;
}

export function useCardCommentThread({
  onAddComment,
  onDeleteComment,
}: UseCardCommentThreadArgs): UseCardCommentThreadResult {
  const { user, token } = useAuth();
  const { boardId } = useBoard();

  const [body, setBody] = useState("");
  const [memberNames, setMemberNames] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<Comment | null>(null);

  useEffect(() => {
    apiRequest<Membership[]>(`/api/boards/${boardId}/members`, { token })
      .then((members) => {
        const names: Record<string, string> = {};
        members.forEach((member) => {
          names[member.user_id] = member.name;
        });
        setMemberNames(names);
      })
      .catch(() => {});
  }, [boardId, token]);

  function authorName(authorId: string): string {
    if (authorId === user?.id) return "You";
    return memberNames[authorId] ?? "Member";
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!isValidBody(body)) return;
    onAddComment(body.trim());
    setBody("");
  }

  function confirmDelete() {
    if (deleteTarget) onDeleteComment(deleteTarget.id);
    setDeleteTarget(null);
  }

  return {
    body,
    setBody,
    handleSubmit,
    authorName,
    deleteTarget,
    requestDelete: setDeleteTarget,
    cancelDelete: () => setDeleteTarget(null),
    confirmDelete,
    canSubmit: isValidBody(body),
  };
}
