"use client";

/**
 * `useMyTasks` — Requirement 27.
 *
 * Fetches `GET /api/cards/mine` (`task-management-backend` Requirement
 * 22) once on mount — no polling, since this list only changes when a
 * Card is (re)assigned, unlike Notifications. Groups the backend's flat
 * per-Card response by `board_id` client-side (the backend returns
 * `board_id`/`board_name` per Card rather than a pre-grouped shape),
 * preserving the backend's own `due_date`-ascending order both across
 * and within each group, since `Array.prototype.reduce` preserves
 * insertion order.
 */

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./useAuth";
import { apiRequest, ApiError } from "../utils/apiClient";
import type { MyTaskCard } from "../types/myTasks";

export interface MyTaskBoardGroup {
  boardId: string;
  boardName: string;
  cards: MyTaskCard[];
}

export interface UseMyTasksResult {
  groups: MyTaskBoardGroup[];
  isLoading: boolean;
  error: ApiError | null;
  refetch: () => void;
}

function groupByBoard(cards: MyTaskCard[]): MyTaskBoardGroup[] {
  const groups: MyTaskBoardGroup[] = [];
  const indexByBoardId = new Map<string, number>();

  for (const card of cards) {
    const existingIndex = indexByBoardId.get(card.board_id);
    if (existingIndex === undefined) {
      indexByBoardId.set(card.board_id, groups.length);
      groups.push({ boardId: card.board_id, boardName: card.board_name, cards: [card] });
    } else {
      groups[existingIndex].cards.push(card);
    }
  }
  return groups;
}

export function useMyTasks(): UseMyTasksResult {
  const { token } = useAuth();

  const [groups, setGroups] = useState<MyTaskBoardGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const fetchMyTasks = useCallback(async () => {
    // `MyTasksPage` calls this hook directly (not gated by a layout the
    // way `/boards/*` pages are), so it can render once before
    // `AppShell`'s own guard has confirmed a Session. Skip the request
    // entirely without a token rather than sending one AuthContext would
    // reject anyway and triggering its global 401 handler redundantly.
    if (!token) return;

    setIsLoading(true);
    setError(null);
    try {
      const cards = await apiRequest<MyTaskCard[]>("/api/cards/mine", { token });
      setGroups(groupByBoard(cards));
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  // Fetch-on-mount: same one-time-external-sync exception documented by
  // `useCardDetail`'s/`useBoardDashboard`'s own mount effects.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    fetchMyTasks();
  }, [fetchMyTasks]);
  /* eslint-enable react-hooks/set-state-in-effect */

  return { groups, isLoading, error, refetch: fetchMyTasks };
}
