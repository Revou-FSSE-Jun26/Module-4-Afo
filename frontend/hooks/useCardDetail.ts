"use client";

/**
 * `useCardDetail` — Requirements 9.2, 13, 14.
 *
 * Fetches a single Card's full detail (`GET .../columns/<columnId>/cards/
 * <cardId>`, for the description/due_date fields `BoardContext`'s
 * Board-list summary doesn't carry — see `BoardCardState`'s doc comment),
 * plus its Comments and Attachments, on open.
 *
 * `addComment`/`addAttachment` and `deleteComment`/`deleteAttachment`
 * have no optimistic-update step: Comments and Attachments carry no
 * drag-and-drop or reorder semantics (unlike `useBoardDnd`'s mutations),
 * so each function sends its request first and only touches local state
 * in the `.then()` — append on a successful add, filter-out on a
 * successful delete — which is also what satisfies Requirements 13.6/14.6
 * ("leave the rendered thread/list unchanged from its last confirmed
 * state" on failure): nothing was changed yet for a failure to revert.
 *
 * Card field editing, deletion, and Label assignment are **not**
 * reimplemented here — per Task 1.15's description, `CardDetailView` and
 * `CardLabelPicker` (Tasks 2.9, 2.10) call `useBoardDnd`'s `updateCard`/
 * `deleteCard`/`assignLabel`/`removeLabel` directly for those, since
 * `BoardContext`'s Columns are the single source of truth for a Card's
 * fields and Labels.
 */

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./useAuth";
import { useBoard } from "../context/BoardContext";
import { useToast } from "../context/ToastContext";
import { apiRequest, ApiError } from "../utils/apiClient";
import { showErrorToast } from "../utils/errorMessages";
import type { Attachment } from "../types/attachment";
import type { Card } from "../types/card";
import type { Comment } from "../types/comment";

export interface UseCardDetailResult {
  card: Card | null;
  comments: Comment[];
  attachments: Attachment[];
  isLoading: boolean;
  error: ApiError | null;
  /** True while an `addAttachment` request is in flight (Requirement 14.4's upload-progress indicator). */
  isUploadingAttachment: boolean;
  addComment: (body: string) => void;
  deleteComment: (commentId: string) => void;
  addAttachment: (file: File, filename?: string) => void;
  deleteAttachment: (attachmentId: string) => void;
}

export function useCardDetail(columnId: string, cardId: string): UseCardDetailResult {
  const { token } = useAuth();
  const { boardId } = useBoard();
  const { show } = useToast();

  const [card, setCard] = useState<Card | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [cardDetail, commentList, attachmentList] = await Promise.all([
        apiRequest<Card>(`/api/boards/${boardId}/columns/${columnId}/cards/${cardId}`, {
          token,
        }),
        apiRequest<Comment[]>(`/api/boards/${boardId}/cards/${cardId}/comments`, { token }),
        apiRequest<Attachment[]>(`/api/boards/${boardId}/cards/${cardId}/attachments`, {
          token,
        }),
      ]);
      setCard(cardDetail);
      setComments(commentList);
      setAttachments(attachmentList);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setIsLoading(false);
    }
  }, [boardId, columnId, cardId, token]);

  // Fetch-on-open: same one-time-external-sync exception documented by
  // `BoardContext`'s/`useBoardDashboard`'s own mount effects.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    fetchAll();
  }, [fetchAll]);
  /* eslint-enable react-hooks/set-state-in-effect */

  function addComment(body: string) {
    apiRequest<Comment>(`/api/boards/${boardId}/cards/${cardId}/comments`, {
      method: "POST",
      token,
      body: { body },
    })
      .then((created) => setComments((prev) => [...prev, created]))
      .catch((err: ApiError) => showErrorToast(show, err));
  }

  function deleteComment(commentId: string) {
    apiRequest<void>(`/api/boards/${boardId}/cards/${cardId}/comments/${commentId}`, {
      method: "DELETE",
      token,
    })
      .then(() => setComments((prev) => prev.filter((comment) => comment.id !== commentId)))
      .catch((err: ApiError) => showErrorToast(show, err));
  }

  function addAttachment(file: File, filename?: string) {
    const formData = new FormData();
    formData.append("file", file);
    if (filename) formData.append("filename", filename);

    setIsUploadingAttachment(true);
    apiRequest<Attachment>(`/api/boards/${boardId}/cards/${cardId}/attachments`, {
      method: "POST",
      token,
      formData,
    })
      .then((created) => setAttachments((prev) => [...prev, created]))
      .catch((err: ApiError) => showErrorToast(show, err))
      .finally(() => setIsUploadingAttachment(false));
  }

  function deleteAttachment(attachmentId: string) {
    apiRequest<void>(`/api/boards/${boardId}/cards/${cardId}/attachments/${attachmentId}`, {
      method: "DELETE",
      token,
    })
      .then(() =>
        setAttachments((prev) => prev.filter((attachment) => attachment.id !== attachmentId))
      )
      .catch((err: ApiError) => showErrorToast(show, err));
  }

  return {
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
  };
}
