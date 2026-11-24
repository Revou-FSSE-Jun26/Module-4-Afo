"use client";

/**
 * `useCreateBoardForm` — Requirements 4.5, 4.6.
 *
 * Client-side bounds mirror `CreateBoardSchema` (app/blueprints/boards/schema.py):
 * name 1-100 non-whitespace-only characters. Holds `CreateBoardForm`'s field,
 * validation, submit, and navigation-on-success logic, per `frontend.md`
 * Component Structure #6.
 */

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../context/ToastContext";
import { ApiError } from "../utils/apiClient";
import { showErrorToast } from "../utils/errorMessages";
import type { Board } from "../types/board";

export interface UseCreateBoardFormResult {
  name: string;
  setName: (name: string) => void;
  error: string | undefined;
  isSubmitting: boolean;
  handleSubmit: (event: FormEvent) => void;
}

function validateName(name: string): string | undefined {
  if (!name.trim() || name.length > 100) {
    return "Name must be 1-100 characters.";
  }
  return undefined;
}

export function useCreateBoardForm(
  onCreate: (name: string) => Promise<Board>
): UseCreateBoardFormResult {
  const router = useRouter();
  const { show } = useToast();

  const [name, setName] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const validationError = validateName(name);
    setError(validationError);
    if (validationError) return;

    setIsSubmitting(true);
    try {
      const board = await onCreate(name);
      setName("");
      router.push(`/boards/${board.id}`);
    } catch (err) {
      showErrorToast(show, err as ApiError);
    } finally {
      setIsSubmitting(false);
    }
  }

  return { name, setName, error, isSubmitting, handleSubmit };
}
