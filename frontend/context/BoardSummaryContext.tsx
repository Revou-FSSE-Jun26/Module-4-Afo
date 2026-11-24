"use client";

/**
 * `BoardSummaryContext`/`BoardSummaryProvider` — Requirement 22.
 *
 * Fetches the current User's Board list once per Session (`GET
 * /api/boards`) and shares it between every consumer that needs "all of
 * my Boards" — the Board Dashboard (`useBoardDashboard`) and the Board
 * Navigation Sidebar (`useBoardSidebar`) — so a Board create/rename/
 * delete performed through either surface is reflected in both without a
 * second fetch (Requirement 22.7, Property 7).
 *
 * `createBoard` lives here (not duplicated in `useBoardDashboard`/
 * `useBoardSidebar`) so both consumers' own create-Board forms call the
 * exact same request-then-patch function.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { apiRequest, ApiError } from "../utils/apiClient";
import { useAuthContext } from "./AuthContext";
import type { Board } from "../types/board";

export interface BoardSummaryContextValue {
  boards: Board[];
  isLoading: boolean;
  error: ApiError | null;
  /** Re-triggers `GET /api/boards`; used by `ErrorState`'s retry control. */
  refresh: () => void;
  /** Calls `POST /api/boards` and appends the result to `boards`. */
  createBoard: (name: string) => Promise<Board>;
  /** Adds a newly created Board, or replaces an existing one by id (rename). */
  upsertBoard: (board: Board) => void;
  /** Removes a Board by id (delete). */
  removeBoard: (boardId: string) => void;
}

const BoardSummaryContext = createContext<BoardSummaryContextValue | null>(null);

export function BoardSummaryProvider({ children }: { children: ReactNode }) {
  const { token } = useAuthContext();
  const [boards, setBoards] = useState<Board[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const fetchBoards = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const nextBoards = await apiRequest<Board[]>("/api/boards", { token });
      setBoards(nextBoards);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  // Fetch-on-mount (and on every token change): a one-time sync with an
  // external system (the API), same category of exception `AuthContext`'s
  // hydration effect and `useBoardDashboard`'s prior fetch-on-mount effect
  // document.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    fetchBoards();
  }, [fetchBoards]);
  /* eslint-enable react-hooks/set-state-in-effect */

  function upsertBoard(board: Board) {
    setBoards((prev) => {
      const exists = prev.some((b) => b.id === board.id);
      return exists ? prev.map((b) => (b.id === board.id ? board : b)) : [...prev, board];
    });
  }

  function removeBoard(boardId: string) {
    setBoards((prev) => prev.filter((b) => b.id !== boardId));
  }

  async function createBoard(name: string): Promise<Board> {
    const board = await apiRequest<Board>("/api/boards", {
      method: "POST",
      token,
      body: { name },
    });
    upsertBoard(board);
    return board;
  }

  return (
    <BoardSummaryContext.Provider
      value={{ boards, isLoading, error, refresh: fetchBoards, createBoard, upsertBoard, removeBoard }}
    >
      {children}
    </BoardSummaryContext.Provider>
  );
}

export function useBoardSummary(): BoardSummaryContextValue {
  const ctx = useContext(BoardSummaryContext);
  if (!ctx) {
    throw new Error("useBoardSummary must be used within a BoardSummaryProvider");
  }
  return ctx;
}
