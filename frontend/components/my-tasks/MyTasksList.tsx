/**
 * `MyTasksList` — Requirement 27. Renders only; the fetch/grouping logic
 * lives in `useMyTasks` (`frontend.md` Component Structure #6).
 *
 * Renders one heading per Board followed by its Cards (27.1); each Card
 * entry shows title, due date, and a Staleness Indicator (27.4), and
 * links to that Card's Board with the same `?card=<id>` query-param
 * convention Search Result navigation already established (27.3) — no
 * change needed to `app/boards/[boardId]/page.tsx` to support it.
 */

import Link from "next/link";
import { ErrorState } from "../shared/ErrorState";
import { LoadingState } from "../shared/LoadingState";
import { StalenessBadge } from "../card-item/StalenessBadge";
import type { MyTaskBoardGroup } from "../../hooks/useMyTasks";
import type { ApiError } from "../../utils/apiClient";
import { getErrorMessage } from "../../utils/errorMessages";

export interface MyTasksListProps {
  groups: MyTaskBoardGroup[];
  isLoading: boolean;
  error: ApiError | null;
  onRetry: () => void;
}

export function MyTasksList({ groups, isLoading, error, onRetry }: MyTasksListProps) {
  if (isLoading) return <LoadingState message="Loading your tasks..." />;
  if (error) return <ErrorState message={getErrorMessage(error)} onRetry={onRetry} />;

  if (groups.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        No tasks assigned to you yet.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {groups.map((group) => (
        <section
          key={group.boardId}
          data-testid={`my-tasks-group-${group.boardId}`}
          className="flex flex-col gap-2"
        >
          <h2 className="text-sm font-semibold uppercase text-muted-foreground">
            {group.boardName}
          </h2>
          <ul className="flex flex-col gap-2">
            {group.cards.map((card) => (
              <li key={card.id}>
                <Link
                  href={`/boards/${group.boardId}?card=${card.id}`}
                  data-testid={`my-tasks-card-${card.id}`}
                  className="flex flex-col gap-1 rounded-md border border-border px-4 py-3 text-sm hover:border-primary hover:bg-muted"
                >
                  <span className="font-medium text-foreground">{card.title}</span>
                  <div className="flex items-center gap-2">
                    {card.due_date && (
                      <span className="text-xs text-muted-foreground">Due {card.due_date}</span>
                    )}
                    <StalenessBadge isStale={card.is_stale} daysInColumn={card.days_in_column} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
