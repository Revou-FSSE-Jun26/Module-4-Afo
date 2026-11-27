/**
 * `StalenessBadge` — Requirements 15.1, 15.2, 15.3.
 *
 * The elapsed-time label (R15.2) always renders; the destructive "stale"
 * styling/marker (R15.1) only renders when `isStale` is true — together
 * these are the glossary's "Staleness Indicator" (badge + label as one
 * unit). Takes only backend-supplied values, per R15.3/design.md Property
 * 3 — `formatDaysInColumn` never recomputes elapsed time client-side.
 */

import { formatDaysInColumn } from "../../utils/dateUtils";

export interface StalenessBadgeProps {
  isStale: boolean;
  daysInColumn: string;
  testId?: string;
}

export function StalenessBadge({ isStale, daysInColumn, testId }: StalenessBadgeProps) {
  const label = formatDaysInColumn(daysInColumn);

  if (!isStale) {
    return (
      <span data-testid={testId} className="text-xs text-muted-foreground">
        {label}
      </span>
    );
  }

  return (
    <span
      data-testid={testId}
      className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
    >
      Stale · {label}
    </span>
  );
}
