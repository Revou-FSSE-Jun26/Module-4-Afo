"use client";

/**
 * `useBoardDashboard` — Requirement 4.
 *
 * Thin wrapper over `BoardSummaryContext` (Requirement 22): the Board
 * list fetch and `createBoard` mutation now live there, shared with the
 * Board Navigation Sidebar, rather than being fetched a second time here.
 * This hook still exists so the Board Dashboard page's own call site
 * (`app/boards/page.tsx`) and its existing interface are unchanged.
 *
 * Covers the data side of the Board Dashboard (AC 4.1-4.5); the loading/
 * empty/error-state JSX and the create-Board form's client-side name
 * validation (AC 4.6) belong to `BoardList`/`CreateBoardForm`.
 */

import { useBoardSummary } from "../context/BoardSummaryContext";
import type { ApiError } from "../utils/apiClient";
import type { Board } from "../types/board";

export interface UseBoardDashboardResult {
  boards: Board[];
  isLoading: boolean;
  error: ApiError | null;
  /** Re-triggers `GET /api/boards`; used by `ErrorState`'s retry control (AC 4.4). */
  refetch: () => void;
  /**
   * Calls `POST /api/boards` with `name` and, on success, appends the
   * created Board to `boards` and returns it so the caller can navigate
   * to its page. Lets any thrown `ApiError` propagate uncaught.
   */
  createBoard: (name: string) => Promise<Board>;
}

export function useBoardDashboard(): UseBoardDashboardResult {
  const { boards, isLoading, error, refresh, createBoard } = useBoardSummary();
  return { boards, isLoading, error, refetch: refresh, createBoard };
}
