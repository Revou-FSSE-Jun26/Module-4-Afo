"use client";

/**
 * `useLoginForm` — Requirement 2.
 *
 * An `AUTHENTICATION_FAILED` response renders a single, non-field-specific
 * message (Requirement 2.2); empty/malformed input is caught client-side
 * first and renders per-field messages (Requirement 2.3). Holds `LoginForm`'s
 * field, validation, and submit logic, per `frontend.md` Component
 * Structure #6.
 */

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./useAuth";
import { useToast } from "../context/ToastContext";
import { ApiError } from "../utils/apiClient";
import { showErrorToast } from "../utils/errorMessages";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FieldErrors {
  email?: string;
  password?: string;
}

export interface UseLoginFormResult {
  email: string;
  setEmail: (email: string) => void;
  password: string;
  setPassword: (password: string) => void;
  fieldErrors: FieldErrors;
  formError: string | null;
  isSubmitting: boolean;
  handleSubmit: (event: FormEvent) => void;
}

function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!email.trim() || !EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (!password) {
    errors.password = "Password is required.";
  }
  return errors;
}

export function useLoginForm(): UseLoginFormResult {
  const router = useRouter();
  const { login } = useAuth();
  const { show } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const errors = validate(email, password);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await login({ email, password });
      router.push("/boards");
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError.code === "AUTHENTICATION_FAILED") {
        setFormError("Incorrect email or password.");
      } else {
        showErrorToast(show, apiError);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return {
    email,
    setEmail,
    password,
    setPassword,
    fieldErrors,
    formError,
    isSubmitting,
    handleSubmit,
  };
}
