"use client";

/**
 * `useInviteMemberForm` — Requirements 6.2, 6.3.
 *
 * Inline errors distinguish a not-found registered User from an
 * already-existing membership, per `error.code` (`USER_NOT_FOUND` /
 * `MEMBERSHIP_ALREADY_EXISTS`), rather than a generic failure message.
 * Holds `InviteMemberForm`'s fields, validation, and submit logic, per
 * `frontend.md` Component Structure #6.
 */

import { useState, type FormEvent } from "react";
import { ApiError } from "../utils/apiClient";
import { getErrorMessage } from "../utils/errorMessages";
import type { Membership } from "../types/membership";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface UseInviteMemberFormResult {
  email: string;
  setEmail: (email: string) => void;
  role: "member" | "viewer";
  setRole: (role: "member" | "viewer") => void;
  error: string | undefined;
  isSubmitting: boolean;
  handleSubmit: (event: FormEvent) => void;
}

export function useInviteMemberForm(
  onInvite: (email: string, role: "member" | "viewer") => Promise<Membership>
): UseInviteMemberFormResult {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "viewer">("member");
  const [error, setError] = useState<string | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (!email.trim() || !EMAIL_PATTERN.test(email)) {
      setError("Enter a valid email address.");
      return;
    }

    setError(undefined);
    setIsSubmitting(true);
    try {
      await onInvite(email, role);
      setEmail("");
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError.code === "USER_NOT_FOUND") {
        setError("No registered user with this email.");
      } else if (apiError.code === "CONFLICT") {
        // Invite's only possible conflict is "already a member" —
        // confirmed against a running backend (Task 2.16) that this
        // comes back as the generic `CONFLICT` code; its `message` is
        // already the specific sentence (Requirement 6.3).
        setError(apiError.message);
      } else {
        setError(getErrorMessage(apiError));
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return { email, setEmail, role, setRole, error, isSubmitting, handleSubmit };
}
