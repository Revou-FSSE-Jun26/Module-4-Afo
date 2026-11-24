"use client";

/**
 * `useRegisterForm` — Requirement 1.
 *
 * Client-side validation bounds mirror `RegisterSchema`
 * (app/blueprints/users/schema.py): `name` 1-100 non-whitespace-only
 * characters, `email` a valid address, `password` 8-128 characters
 * (Requirement 1.2, design.md Property 4). Holds `RegisterForm`'s fields,
 * password-visibility toggle, validation, and submit logic, per
 * `frontend.md` Component Structure #6.
 */

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./useAuth";
import { useToast } from "../context/ToastContext";
import { ApiError } from "../utils/apiClient";
import { getErrorFields, showErrorToast } from "../utils/errorMessages";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
}

export interface UseRegisterFormResult {
  name: string;
  setName: (name: string) => void;
  email: string;
  setEmail: (email: string) => void;
  password: string;
  setPassword: (password: string) => void;
  isPasswordVisible: boolean;
  togglePasswordVisibility: () => void;
  fieldErrors: FieldErrors;
  isSubmitting: boolean;
  handleSubmit: (event: FormEvent) => void;
}

function validate(name: string, email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!name.trim() || name.length > 100) {
    errors.name = "Name must be 1-100 characters.";
  }
  if (!email.trim() || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (password.length < 8 || password.length > 128) {
    errors.password = "Password must be 8-128 characters.";
  }
  return errors;
}

export function useRegisterForm(): UseRegisterFormResult {
  const router = useRouter();
  const { register } = useAuth();
  const { show } = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  function togglePasswordVisibility() {
    setIsPasswordVisible((prev) => !prev);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const errors = validate(name, email, password);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await register({ name, email, password });
      router.push("/boards");
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError.code === "CONFLICT") {
        // Registration's only possible conflict is a duplicate email —
        // confirmed against a running backend (Task 2.16) that this
        // comes back as the generic `CONFLICT` code, not a distinct
        // `EMAIL_ALREADY_REGISTERED` one; the backend's own `message`
        // is already the specific "this email is already registered"
        // sentence (Requirement 1.3).
        setFieldErrors({ email: apiError.message });
      } else if (apiError.code === "VALIDATION_ERROR") {
        const fields = getErrorFields(apiError) ?? {};
        setFieldErrors({
          name: fields.name?.[0],
          email: fields.email?.[0],
          password: fields.password?.[0],
        });
      } else {
        showErrorToast(show, apiError);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return {
    name,
    setName,
    email,
    setEmail,
    password,
    setPassword,
    isPasswordVisible,
    togglePasswordVisibility,
    fieldErrors,
    isSubmitting,
    handleSubmit,
  };
}
