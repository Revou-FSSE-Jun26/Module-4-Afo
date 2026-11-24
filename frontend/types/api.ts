/**
 * Shared API response/error shapes.
 *
 * Mirrors the backend's `{data: ...}` / `{error: ...}` response envelope
 * (see task-management-backend's error-handling design). `ApiErrorShape`
 * is the raw JSON shape of the `error` object in a non-2xx response body.
 * `ApiError` is the shape `utils/apiClient.ts` (Task 1.3) builds its
 * `ApiError` class around — defined here only as a shape, with no
 * behavior, so the two tasks don't duplicate the field list.
 */

export interface ApiErrorShape {
  code: string;
  message: string;
  fields?: Record<string, string[]>;
}

export interface ApiError extends ApiErrorShape {
  status?: number;
}
