"use client";

/**
 * `CreateBoardForm` — Requirements 4.5, 4.6. Renders only; field state,
 * validation, submit, and navigation-on-success live in `useCreateBoardForm`
 * (`frontend.md` Component Structure #6).
 */

import { BaseButton } from "../shared/BaseButton";
import { BaseInput } from "../shared/BaseInput";
import { useCreateBoardForm } from "../../hooks/useCreateBoardForm";
import type { Board } from "../../types/board";

export interface CreateBoardFormProps {
  onCreate: (name: string) => Promise<Board>;
}

export function CreateBoardForm({ onCreate }: CreateBoardFormProps) {
  const { name, setName, error, isSubmitting, handleSubmit } = useCreateBoardForm(onCreate);

  return (
    <form onSubmit={handleSubmit} className="flex items-start gap-3">
      <div className="flex-1">
        <BaseInput
          id="board-name"
          placeholder="New board name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={error}
          data-testid="create-board-name-input"
        />
      </div>
      <BaseButton type="submit" disabled={isSubmitting} data-testid="create-board-submit-button">
        {isSubmitting ? "Creating..." : "Create board"}
      </BaseButton>
    </form>
  );
}
