"use client";

/**
 * `useChangePasswordForm` — Requirement 19.
 *
 * Client-side validation mirrors `ChangePasswordSchema`
 * (app/blueprints/users/schema.py): `new_password` 8-128 characters, and
 * must match `confirm_new_password` before anything is sent (Requirement
 * 19.6). Holds `ChangePasswordForm`'s fields, validation, and submit logic,
 * per `frontend.md` Component Structure #6.
 */

import { useState, type FormEvent } from "react";
import { useAuth } from "./useAuth";
import { useToast } from "../context/ToastContext";
import { ApiError } from "../utils/apiClient";
import { getErrorFields, showErrorToast } from "../utils/errorMessages";

interface FieldErrors {
  currentPassword?: string;
  newPassword?: string;
  confirmNewPassword?: string;
}

export interface UseChangePasswordFormResult {
  currentPassword: string;
  setCurrentPassword: (value: string) => void;
  newPassword: string;
  setNewPassword: (value: string) => void;
  confirmNewPassword: string;
  setConfirmNewPassword: (value: string) => void;
  fieldErrors: FieldErrors;
  isSubmitting: boolean;
  handleSubmit: (event: FormEvent) => void;
}

function validate(newPassword: string, confirmNewPassword: string): FieldErrors {
  const errors: FieldErrors = {};
  if (newPassword.length < 8 || newPassword.length > 128) {
    errors.newPassword = "New password must be 8-128 characters.";
  }
  if (newPassword !== confirmNewPassword) {
    errors.confirmNewPassword = "Passwords do not match.";
  }
  return errors;
}

export function useChangePasswordForm(onSuccess: () => void): UseChangePasswordFormResult {
  const { changePassword } = useAuth();
  const { show } = useToast();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const errors = validate(newPassword, confirmNewPassword);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await changePassword({ current_password: currentPassword, new_password: newPassword });
      show("success", "Password updated.");
      onSuccess();
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError.code === "AUTHENTICATION_FAILED") {
        // Reuses the login endpoint's error code, but this form's only
        // possible cause is a wrong current password — the backend's own
        // message ("Current password is incorrect.") is specific here,
        // unlike the login form's deliberately generic message for the
        // same code (design.md's Error Handling & Toast Mapping table).
        setFieldErrors({ currentPassword: apiError.message });
      } else if (apiError.code === "VALIDATION_ERROR") {
        const fields = getErrorFields(apiError) ?? {};
        setFieldErrors({
          currentPassword: fields.current_password?.[0],
          newPassword: fields.new_password?.[0],
        });
      } else {
        showErrorToast(show, apiError);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return {
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    confirmNewPassword,
    setConfirmNewPassword,
    fieldErrors,
    isSubmitting,
    handleSubmit,
  };
}
