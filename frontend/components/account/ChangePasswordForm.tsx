"use client";

/**
 * `ChangePasswordForm` — Requirement 19. Renders only; fields, validation,
 * and submit logic live in `useChangePasswordForm` (`frontend.md`
 * Component Structure #6).
 *
 * Rendered inside `BaseModal` by `UserMenu`'s "Reset Password" item.
 */

import { BaseButton } from "../shared/BaseButton";
import { BaseInput } from "../shared/BaseInput";
import { useChangePasswordForm } from "../../hooks/useChangePasswordForm";

export interface ChangePasswordFormProps {
  onSuccess: () => void;
}

export function ChangePasswordForm({ onSuccess }: ChangePasswordFormProps) {
  const {
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    confirmNewPassword,
    setConfirmNewPassword,
    fieldErrors,
    isSubmitting,
    handleSubmit,
  } = useChangePasswordForm(onSuccess);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <BaseInput
        id="current_password"
        label="Current password"
        type="password"
        value={currentPassword}
        onChange={(event) => setCurrentPassword(event.target.value)}
        error={fieldErrors.currentPassword}
        autoComplete="current-password"
      />
      <BaseInput
        id="new_password"
        label="New password"
        type="password"
        value={newPassword}
        onChange={(event) => setNewPassword(event.target.value)}
        error={fieldErrors.newPassword}
        autoComplete="new-password"
      />
      <BaseInput
        id="confirm_new_password"
        label="Confirm new password"
        type="password"
        value={confirmNewPassword}
        onChange={(event) => setConfirmNewPassword(event.target.value)}
        error={fieldErrors.confirmNewPassword}
        autoComplete="new-password"
      />
      <BaseButton type="submit" disabled={isSubmitting} className="mt-2">
        {isSubmitting ? "Updating..." : "Update password"}
      </BaseButton>
    </form>
  );
}
