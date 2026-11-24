/**
 * API client layer.
 *
 * Wraps `fetch` for every call the frontend makes to the backend API:
 * attaches the bearer token when supplied, unwraps the `{data}`/`{error}`
 * response envelope, and throws an `ApiError` on a non-2xx response.
 *
 * `registerUnauthorizedHandler` lets `AuthContext` register a single
 * global callback that `apiRequest` invokes whenever it catches an
 * `AUTHENTICATION_REQUIRED` error, so every hook gets centralized 401
 * handling (log out + redirect to `/login`, Requirement 2.6) for free.
 */

import type { ApiErrorShape } from "../types/api";

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public fields?: Record<string, string[]>,
    public status?: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  token?: string | null;
  /** JSON-serialized unless `formData` is set. */
  body?: unknown;
  /** Used only by attachment upload (Requirement 14). */
  formData?: FormData;
}

let unauthorizedHandler: (() => void) | null = null;

/**
 * Registers the callback invoked whenever `apiRequest` catches an
 * `ApiError` with `code === "AUTHENTICATION_REQUIRED"`. Only one handler
 * is kept at a time; a later call replaces the previous one.
 */
export function registerUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (!options.formData) headers["Content-Type"] = "application/json";

  const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.formData ?? (options.body ? JSON.stringify(options.body) : undefined),
  });

  if (res.status === 204) return undefined as T;

  if (!res.ok) {
    let err: ApiErrorShape | undefined;
    try {
      err = (await res.json()).error;
    } catch {
      // Non-JSON error body (e.g. an HTML page from a proxy/5xx) — fall
      // through to the generic error below instead of throwing here.
    }
    const apiError = new ApiError(
      err?.code ?? "UNKNOWN_ERROR",
      err?.message ?? `Request failed with status ${res.status}.`,
      err?.fields,
      res.status
    );
    if (apiError.code === "AUTHENTICATION_REQUIRED") {
      unauthorizedHandler?.();
    }
    throw apiError;
  }

  const body = await res.json();
  return body.data as T;
}
