"use client";

/**
 * `useCardAttachmentList` — Requirement 14.
 *
 * File-select upload only (Requirement 11.9 excludes OS file-drag), with
 * client-side size (10 MB)/filename-length (255) checks mirroring
 * `AddAttachmentSchema`/`validate_file_size`
 * (app/blueprints/attachments/schema.py) before the request is ever sent
 * (R14.3). Uploader name resolution has the same "no name on the response,
 * resolve against a local member-list fetch" shape as
 * `useCardCommentThread`'s author names.
 *
 * Holds `CardAttachmentList`'s uploader-name lookup, file validation, the
 * file input ref, and delete-confirmation state, per `frontend.md`
 * Component Structure #6.
 */

import { useEffect, useRef, useState, type ChangeEvent, type RefObject } from "react";
import { useAuth } from "./useAuth";
import { useBoard } from "../context/BoardContext";
import { apiRequest } from "../utils/apiClient";
import type { Attachment } from "../types/attachment";
import type { Membership } from "../types/membership";

const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_FILENAME_LENGTH = 255;

export interface UseCardAttachmentListArgs {
  onAddAttachment: (file: File, filename?: string) => void;
  onDeleteAttachment: (attachmentId: string) => void;
}

export interface UseCardAttachmentListResult {
  fileInputRef: RefObject<HTMLInputElement | null>;
  fileError: string | undefined;
  handleFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  triggerFileSelect: () => void;
  uploaderName: (uploadedBy: string) => string;
  deleteTarget: Attachment | null;
  requestDelete: (attachment: Attachment) => void;
  cancelDelete: () => void;
  confirmDelete: () => void;
}

export function useCardAttachmentList({
  onAddAttachment,
  onDeleteAttachment,
}: UseCardAttachmentListArgs): UseCardAttachmentListResult {
  const { user, token } = useAuth();
  const { boardId } = useBoard();

  const [uploaderNames, setUploaderNames] = useState<Record<string, string>>({});
  const [fileError, setFileError] = useState<string | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Attachment | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiRequest<Membership[]>(`/api/boards/${boardId}/members`, { token })
      .then((members) => {
        const names: Record<string, string> = {};
        members.forEach((member) => {
          names[member.user_id] = member.name;
        });
        setUploaderNames(names);
      })
      .catch(() => {});
  }, [boardId, token]);

  function uploaderName(uploadedBy: string): string {
    if (uploadedBy === user?.id) return "You";
    return uploaderNames[uploadedBy] ?? "Member";
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
      setFileError("File must be at most 10 MB.");
      return;
    }
    if (file.name.length > MAX_FILENAME_LENGTH) {
      setFileError("Filename must be at most 255 characters.");
      return;
    }

    setFileError(undefined);
    onAddAttachment(file);
  }

  function confirmDelete() {
    if (deleteTarget) onDeleteAttachment(deleteTarget.id);
    setDeleteTarget(null);
  }

  return {
    fileInputRef,
    fileError,
    handleFileChange,
    triggerFileSelect: () => fileInputRef.current?.click(),
    uploaderName,
    deleteTarget,
    requestDelete: setDeleteTarget,
    cancelDelete: () => setDeleteTarget(null),
    confirmDelete,
  };
}
