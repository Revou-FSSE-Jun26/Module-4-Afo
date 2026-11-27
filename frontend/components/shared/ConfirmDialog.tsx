"use client";

/**
 * `ConfirmDialog` — confirmation prompt shared by every destructive or
 * state-changing action that requires one (Requirements 5.3, 6.5, 7.3,
 * 9.4, 11.2, 12.4, 13.4, 14.5), built on `BaseModal` per `frontend.md`
 * Styling Standards #6 instead of a hand-rolled overlay per call site.
 */

import { BaseButton } from "./BaseButton";
import { BaseModal } from "./BaseModal";

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  isDestructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = "Confirm",
  isDestructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <BaseModal isOpen={isOpen} onClose={onCancel} title={title} testId="confirm-dialog">
      <p className="text-sm text-foreground">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <BaseButton
          variant="secondary"
          onClick={onCancel}
          data-testid="confirm-dialog-cancel-button"
        >
          Cancel
        </BaseButton>
        <BaseButton
          variant={isDestructive ? "destructive" : "primary"}
          onClick={onConfirm}
          data-testid="confirm-dialog-confirm-button"
        >
          {confirmLabel}
        </BaseButton>
      </div>
    </BaseModal>
  );
}
