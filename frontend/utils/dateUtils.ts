/**
 * Formats the backend's `days_in_column` value into a human-readable
 * elapsed-time label (Requirement 15.2).
 *
 * `days_in_column` (see `CardResponseSchema` /
 * `card_service.compute_staleness`) is a `Decimal` serialized as a
 * string, e.g. `"2.50"` or `"0.00"`, representing elapsed days
 * (elapsed hours / 24) as computed by the backend at response time.
 *
 * Per Requirement 15.3 and design.md's Property 3, the frontend MUST
 * treat `is_stale`/`days_in_column` as backend-computed values and must
 * NOT derive or override elapsed time on the client. Accordingly, this
 * module takes `days_in_column` itself as its only input — never a
 * `Date`, `now`, or `column_entered_at` — so there is no way to
 * recompute elapsed time client-side.
 *
 * Display convention (applied consistently):
 *  - `< 1` day: `"<1 day"`.
 *  - `>= 1` day: the value rounded to the nearest whole day, rendered as
 *    `"1 day"` (singular) or `"N days"` (plural), e.g. `"2.50"` -> `"3
 *    days"`, `"1.40"` -> `"1 day"`.
 *  - Malformed/unparsable input (e.g. resulting in `NaN`, or negative)
 *    falls back to a safe placeholder string instead of throwing.
 */

const FALLBACK_LABEL = "Unknown";

/**
 * Converts the backend's `days_in_column` (string or pre-parsed number)
 * into a human-readable elapsed-time label. Pure and input-driven only:
 * the same `daysInColumn` value always yields the same label.
 */
export function formatDaysInColumn(daysInColumn: string | number): string {
  const value =
    typeof daysInColumn === "number" ? daysInColumn : Number(daysInColumn);

  if (!Number.isFinite(value) || value < 0) {
    return FALLBACK_LABEL;
  }

  if (value < 1) {
    return "<1 day";
  }

  const roundedDays = Math.round(value);
  return roundedDays === 1 ? "1 day" : `${roundedDays} days`;
}

/**
 * Formats `date` (local time, defaulting to now) as a `YYYY-MM-DD` string —
 * the same shape `due_date` is already serialized as — so it can be
 * compared against a Card's `due_date` with plain string comparison
 * (Requirement 24.3's Due Date filter categories).
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Formats an ISO timestamp (e.g. a Notification's `created_at`) as a
 * short relative-time label for display (Requirement 21.4) — distinct
 * from `formatDaysInColumn` above: there is no backend-computed
 * equivalent for a Notification's age, so this is the one place the
 * frontend computes elapsed time itself.
 */
export function formatRelativeTime(isoString: string, now: Date = new Date()): string {
  const then = new Date(isoString).getTime();
  if (!Number.isFinite(then)) return isoString;

  const diffMinutes = Math.floor((now.getTime() - then) / 60000);
  if (diffMinutes < 1) return "just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;

  return new Date(isoString).toLocaleDateString();
}
