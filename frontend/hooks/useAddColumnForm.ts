"use client";

/**
 * `useAddColumnForm` — Requirements 7.1, 7.5.
 *
 * Client-side bound mirrors `CreateColumnSchema`
 * (app/blueprints/columns/schema.py): name 1-255 non-whitespace-only
 * characters. `onCreate` is `useBoardDnd().createColumn`, which applies
 * its own Optimistic Update and handles failure, so this hook only
 * validates and resets the field. Holds `AddColumnForm`'s field,
 * validation, and submit logic, per `frontend.md` Component Structure #6.
 */

import { useState, type FormEvent } from "react";

export interface UseAddColumnFormResult {
  name: string;
  setName: (name: string) => void;
  error: string | undefined;
  handleSubmit: (event: FormEvent) => void;
}

function validateName(name: string): string | undefined {
  if (!name.trim() || name.length > 255) {
    return "Name must be 1-255 characters.";
  }
  return undefined;
}

export function useAddColumnForm(onCreate: (name: string) => void): UseAddColumnFormResult {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const validationError = validateName(name);
    setError(validationError);
    if (validationError) return;

    onCreate(name.trim());
    setName("");
  }

  return { name, setName, error, handleSubmit };
}
