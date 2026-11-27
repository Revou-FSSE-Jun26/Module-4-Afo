/**
 * `BoardList` — Requirements 4.1-4.4.
 *
 * Renders the loading/error states shared app-wide, an explicit empty
 * message when the User has no Board membership (Requirement 4.2 — never
 * an unexplained empty list), or the Board list itself as navigable
 * entries.
 */

import Link from "next/link";
import { ErrorState } from "../shared/ErrorState";
import { LoadingState } from "../shared/LoadingState";
import type { ApiError } from "../../utils/apiClient";
import type { Board } from "../../types/board";
import { getErrorMessage } from "../../utils/errorMessages";

export interface BoardListProps {
  boards: Board[];
  isLoading: boolean;
  error: ApiError | null;
  onRetry: () => void;
}

export function BoardList({ boards, isLoading, error, onRetry }: BoardListProps) {
  if (isLoading) return <LoadingState message="Loading your boards..." />;
  if (error) {
    return (
      <ErrorState
        message={getErrorMessage(error)}
        onRetry={onRetry}
        testId="board-list-error"
      />
    );
  }

  if (boards.length === 0) {
    return (
      <p data-testid="board-list-empty" className="py-8 text-center text-sm text-muted-foreground">
        You don&apos;t belong to any boards yet. Create one to get started.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {boards.map((board) => (
        <li key={board.id}>
          <Link
            href={`/boards/${board.id}`}
            data-testid={`board-list-item-${board.id}`}
            className="block rounded-md border border-border px-4 py-3 text-sm font-medium text-foreground hover:border-primary hover:bg-muted"
          >
            {board.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
