"use client";

/**
 * `AddColumnForm` — Requirements 7.1, 7.5. Renders only; the field,
 * validation, and submit logic live in `useAddColumnForm` (`frontend.md`
 * Component Structure #6).
 */

import { BaseButton } from "../shared/BaseButton";
import { BaseInput } from "../shared/BaseInput";
import { useAddColumnForm } from "../../hooks/useAddColumnForm";

export interface AddColumnFormProps {
  onCreate: (name: string) => void;
}

export function AddColumnForm({ onCreate }: AddColumnFormProps) {
  const { name, setName, error, handleSubmit } = useAddColumnForm(onCreate);

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full shrink-0 flex-col gap-2 rounded-md border border-dashed border-border p-3 md:w-72"
    >
      <BaseInput
        placeholder="Add a column"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={error}
        data-testid="add-column-input"
      />
      <BaseButton type="submit" variant="secondary" data-testid="add-column-submit-button">
        Add column
      </BaseButton>
    </form>
  );
}
