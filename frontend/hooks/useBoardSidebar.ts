"use client";

/**
 * `useBoardSidebar` — Requirement 22.
 *
 * Reads the shared `BoardSummaryContext` list, derives the active Board
 * from the current route (`useParams`), and holds the Sidebar's own
 * open/collapsed state (22.8) and create-Board modal toggle (22.6), per
 * `frontend.md` Component Structure #6.
 */

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useBoardSummary } from "../context/BoardSummaryContext";
import type { ApiError } from "../utils/apiClient";
import type { Board } from "../types/board";

export interface UseBoardSidebarResult {
  boards: Board[];
  isLoading: boolean;
  error: ApiError | null;
  refresh: () => void;
  activeBoardId: string | undefined;
  isOpen: boolean;
  toggle: () => void;
  isCreateFormOpen: boolean;
  openCreateForm: () => void;
  closeCreateForm: () => void;
  createBoard: (name: string) => Promise<Board>;
}

export function useBoardSidebar(): UseBoardSidebarResult {
  const { boards, isLoading, error, refresh, createBoard } = useBoardSummary();
  const params = useParams<{ boardId?: string }>();
  const [isOpen, setIsOpen] = useState(true);
  const [isCreateFormOpen, setIsCreateFormOpen] = useState(false);

  // Below the `md:` breakpoint the Sidebar starts collapsed to its 52px
  // rail; at/above it, expanded by default (22.8). `window.matchMedia` is
  // browser-only, so this can't be computed during render (which also
  // runs on the server) — mirrors the one-time-external-read pattern
  // `AuthContext`'s hydration effect documents.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setIsOpen(window.matchMedia("(min-width: 768px)").matches);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function createBoardAndCloseForm(name: string): Promise<Board> {
    const board = await createBoard(name);
    setIsCreateFormOpen(false);
    return board;
  }

  return {
    boards,
    isLoading,
    error,
    refresh,
    activeBoardId: params.boardId,
    isOpen,
    toggle: () => setIsOpen((prev) => !prev),
    isCreateFormOpen,
    openCreateForm: () => setIsCreateFormOpen(true),
    closeCreateForm: () => setIsCreateFormOpen(false),
    createBoard: createBoardAndCloseForm,
  };
}
