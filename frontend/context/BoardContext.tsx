"use client";

/**
 * `BoardContext`/`BoardProvider` — Requirement 16.2.
 *
 * Holds a single Board's Columns (each with nested Cards) and the current
 * User's `myRole` on that Board in memory, fetched by `boardId` on mount.
 *
 * `GET /api/boards/<id>` (`BoardDetailResponseSchema`) and
 * `GET /api/boards/<id>/members` (`MembershipResponseSchema`) are issued
 * in parallel (design.md "Role derivation"); `myRole` is derived by
 * matching the current User's id against the member list and is
 * re-derived every time the member list is re-fetched via `refetchBoard()`,
 * satisfying Requirement 16.2 (a Role change is reflected the next time
 * the Board's data is re-fetched).
 *
 * This task (1.11) only populates the read side of the Context —
 * fetch-on-mount, `myRole` derivation, loading/error state, and
 * `refetchBoard()`. The mutation functions (`reorderColumn`, `moveCard`,
 * `createColumn`, etc.) described in design.md's "`BoardContext` and
 * `useBoardDnd` — Optimistic Updates" section are added on top of this
 * Context by `useBoardDnd` (Task 1.13), which is why `setColumns` (the
 * raw state setter), `labels`/`setLabels`, and `boardId` are exposed on
 * `BoardContextValue` below even though nothing in this file calls them
 * itself.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { apiRequest, ApiError } from "../utils/apiClient";
import { useAuthContext } from "./AuthContext";
import type { BoardDetail, CardSummary, ColumnSummary } from "../types/board";
import type { Label } from "../types/label";
import type { Membership, Role } from "../types/membership";

/**
 * A Card as held in `BoardContext`'s live state. Since the
 * `board-detail-nested-fields` backend bugfix, `CardSummary` itself
 * already carries `version`/`is_stale`/`days_in_column`/`label_ids`/
 * `comment_count` straight from `GET /api/boards/<id>` — these are
 * plain aliases, not extensions, kept as distinct names so call sites
 * read "live Board state" rather than "raw API response shape".
 */
export type BoardCardState = CardSummary;

/** A Column as held in `BoardContext`'s live state. See `BoardCardState`. */
export type BoardColumnState = ColumnSummary;

export interface BoardContextValue {
  /** The Board this Context was instantiated for; `useBoardDnd` (Task 1.13) needs this to build endpoint URLs. */
  boardId: string;
  board: BoardDetail | null;
  columns: BoardColumnState[];
  /**
   * The raw `columns` state setter, exposed so `useBoardDnd` (Task 1.13)
   * can build its optimistic-update/revert mutation functions on top of
   * this same Context value rather than this file re-implementing each
   * one. Not intended to be called outside that hook.
   */
  setColumns: Dispatch<SetStateAction<BoardColumnState[]>>;
  /**
   * The current Board's available Labels, fetched via `GET
   * /api/boards/<id>/labels` alongside the Board detail and member list
   * (Requirement 12.1's "list Board Labels" addition — this Context
   * previously had no such endpoint to call and only ever held Labels
   * created this session; see `task-management-frontend` CHANGELOG for
   * the round that added it).
   */
  labels: Label[];
  /** Raw `labels` state setter; see `setColumns`'s doc comment — same rationale, for `useBoardDnd`'s Label mutations. */
  setLabels: Dispatch<SetStateAction<Label[]>>;
  /**
   * The Board's full member list, from the same `GET /api/boards/<id>/members`
   * request already issued to derive `myRole` — exposed as-is so
   * `AssigneePicker`/`CardItem`/`BoardFilterBar` (Requirements 20, 24) can
   * read member names with no additional fetch. Not kept in sync with
   * `MemberPanel`'s own `useBoardMembers` mutations (invite/role-change/
   * remove) until the next `refetchBoard()`, the same staleness window
   * `myRole` itself already has (Requirement 16.2).
   */
  members: Membership[];
  myRole: Role | null;
  isLoading: boolean;
  error: ApiError | null;
  refetchBoard: () => void;
}

export const BoardContext = createContext<BoardContextValue | null>(null);

export function BoardProvider({
  boardId,
  children,
}: {
  boardId: string;
  children: ReactNode;
}) {
  const { token, user } = useAuthContext();
  const [board, setBoard] = useState<BoardDetail | null>(null);
  const [columns, setColumns] = useState<BoardColumnState[]>([]);
  // See `BoardContextValue.labels`'s doc comment: there is no list
  // endpoint, so this only ever grows from Labels created this session.
  const [labels, setLabels] = useState<Label[]>([]);
  const [members, setMembers] = useState<Membership[]>([]);
  const [myRole, setMyRole] = useState<Role | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const fetchBoard = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [boardDetail, members, boardLabels] = await Promise.all([
        apiRequest<BoardDetail>(`/api/boards/${boardId}`, { token }),
        apiRequest<Membership[]>(`/api/boards/${boardId}/members`, { token }),
        apiRequest<Label[]>(`/api/boards/${boardId}/labels`, { token }),
      ]);
      setBoard(boardDetail);
      setColumns(boardDetail.columns);
      setMyRole(
        members.find((m) => m.user_id === user?.id)?.role ?? null
      );
      setLabels(boardLabels);
      setMembers(members);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setIsLoading(false);
    }
  }, [boardId, token, user?.id]);

  // Fetch-on-mount (and on every `boardId`/token/user change): a one-time
  // sync with an external system (the API), same category of exception
  // `AuthContext`'s hydration effect documents. `fetchBoard` itself calls
  // `setIsLoading`/`setError` synchronously before its first `await`, which
  // the lint rule below otherwise flags on any effect-invoked function.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    fetchBoard();
  }, [fetchBoard]);
  /* eslint-enable react-hooks/set-state-in-effect */

  return (
    <BoardContext.Provider
      value={{
        boardId,
        board,
        columns,
        setColumns,
        labels,
        setLabels,
        members,
        myRole,
        isLoading,
        error,
        refetchBoard: fetchBoard,
      }}
    >
      {children}
    </BoardContext.Provider>
  );
}

/**
 * Internal helper exposing `BoardContext`'s value as-is. The public
 * `useBoard()` hook that `BoardProvider`'s consumers call is implemented
 * here directly (per this task's scope) since no further wrapping is
 * needed beyond this task — `useBoardDnd` (Task 1.13) builds mutation
 * functions on top of this same Context value rather than replacing it.
 */
export function useBoard(): BoardContextValue {
  const ctx = useContext(BoardContext);
  if (!ctx) {
    throw new Error("useBoard must be used within a BoardProvider");
  }
  return ctx;
}
