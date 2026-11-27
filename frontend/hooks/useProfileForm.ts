"use client";

/**
 * `useProfileForm` — Requirement 26.
 *
 * Seeds local `name`/`email` state from `AuthContext`'s `user` on mount
 * (26.1). Client-side validation mirrors `UpdateProfileSchema`
 * (app/blueprints/users/schema.py): `name` 1-100 non-blank characters,
 * `email` 1-254 characters in a valid format — the same bounds
 * `RegisterSchema` already uses (design.md Property 4). Holds
 * `ProfileForm`'s fields, validation, and submit logic, per `frontend.md`
 * Component Structure #6.
 */

import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "./useAuth";
import { useToast } from "../context/ToastContext";
import { ApiError } from "../utils/apiClient";
import { getErrorFields, showErrorToast } from "../utils/errorMessages";

interface FieldErrors {
  name?: string;
  email?: string;
}

export interface UseProfileFormResult {
  name: string;
  setName: (value: string) => void;
  email: string;
  setEmail: (value: string) => void;
  fieldErrors: FieldErrors;
  isSubmitting: boolean;
  handleSubmit: (event: FormEvent) => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(name: string, email: string): FieldErrors {
  const errors: FieldErrors = {};
  if (name.trim().length === 0 || name.length > 100) {
    errors.name = "Name must be 1-100 characters.";
  }
  if (email.length === 0 || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  return errors;
}

export function useProfileForm(): UseProfileFormResult {
  const { user, updateProfile } = useAuth();
  const { show } = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Seeds the form once `user` is available (it may still be `null` on
  // the first render, while `AuthContext` is hydrating) — a one-time
  // sync from external Session state, the same reasoning
  // `AuthContext`'s own `localStorage` hydration effect uses.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
    }
  }, [user]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const errors = validate(name, email);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await updateProfile({ name, email });
      show("success", "Profile updated.");
      setFieldErrors({});
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError.code === "CONFLICT") {
        // This form's only possible conflict cause is a duplicate email
        // (R21.3) — shown inline on the `email` field using the
        // backend's own message, the same pattern `ChangePasswordForm`
        // uses for `AUTHENTICATION_FAILED`.
        setFieldErrors({ email: apiError.message });
      } else if (apiError.code === "VALIDATION_ERROR") {
        const fields = getErrorFields(apiError) ?? {};
        setFieldErrors({
          name: fields.name?.[0],
          email: fields.email?.[0],
        });
      } else {
        showErrorToast(show, apiError);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return { name, setName, email, setEmail, fieldErrors, isSubmitting, handleSubmit };
}
