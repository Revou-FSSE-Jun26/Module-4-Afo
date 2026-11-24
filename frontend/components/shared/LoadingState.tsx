/**
 * `LoadingState` — Requirement 18.1. Shared loading placeholder for every
 * primary-content fetch (Dashboard list, Board detail, Card Detail View).
 */

export interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = "Loading..." }: LoadingStateProps) {
  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground"
    >
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
      <p className="text-sm">{message}</p>
    </div>
  );
}
