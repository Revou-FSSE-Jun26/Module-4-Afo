/**
 * `ErrorState` — Requirement 18.2. Shared error placeholder for every
 * primary-content fetch, with an optional retry control.
 */

import { BaseButton } from "./BaseButton";

export interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-3 py-12 text-center">
      <p className="text-sm text-destructive">{message}</p>
      {onRetry && (
        <BaseButton variant="secondary" onClick={onRetry}>
          Try again
        </BaseButton>
      )}
    </div>
  );
}
