"use client";

/**
 * `useGlobalSearch` — Requirement 23. Backs `SearchProvider`
 * (`SearchContext.tsx`), mirroring the `NotificationContext`/
 * `useNotificationPolling` split: a plain hook holding all of the
 * feature's state and timers, called once by the Context's provider.
 *
 * Debounces `query` at `debounceMs` (23.9) via a `setTimeout` restarted
 * on every `query` change and cleared by the effect's own cleanup before
 * the next keystroke's effect runs — the same cancellation shape
 * `useNotificationPolling` uses for its interval timer. Also owns the
 * outside-click/Escape-to-close behavior for the results panel (23.10),
 * the same pattern `UserMenu` uses, via a `containerRef` the `SearchBar`
 * component attaches to its wrapping element.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest, ApiError } from "../utils/apiClient";
import type { SearchResults } from "../types/search";

const EMPTY_RESULTS: SearchResults = { boards: [], columns: [], cards: [], comments: [] };

export interface UseGlobalSearchResult {
  query: string;
  setQuery: (query: string) => void;
  results: SearchResults;
  isLoading: boolean;
  error: ApiError | null;
  isOpen: boolean;
  retry: () => void;
  close: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

export function useGlobalSearch(token: string | null, debounceMs = 300): UseGlobalSearchResult {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults>(EMPTY_RESULTS);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const runSearch = useCallback(
    async (trimmedQuery: string) => {
      setIsLoading(true);
      try {
        const data = await apiRequest<SearchResults>(
          `/api/search?q=${encodeURIComponent(trimmedQuery)}`,
          { token }
        );
        setResults(data);
        setError(null);
      } catch (err) {
        setError(err as ApiError);
      } finally {
        setIsLoading(false);
      }
    },
    [token]
  );

  // Debounce (23.9): a fresh `query` change clears the previous timer
  // (this effect's own cleanup) before scheduling a new one, so a burst
  // of keystrokes within `debounceMs` sends at most one request, for the
  // last value typed.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(EMPTY_RESULTS);
      setError(null);
      setIsOpen(false);
      return; // Requirement 23.5: no request, no panel, for empty/whitespace-only input
    }
    setIsOpen(true);
    const timerId = setTimeout(() => runSearch(trimmed), debounceMs);
    return () => clearTimeout(timerId);
  }, [query, debounceMs, runSearch]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Outside-click/Escape closes the panel without clearing `query`
  // (23.10) — the same pattern `UserMenu` uses.
  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }
    function handleOutsideClick(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isOpen]);

  return {
    query,
    setQuery,
    results,
    isLoading,
    error,
    isOpen,
    retry: () => {
      const trimmed = query.trim();
      if (trimmed) runSearch(trimmed);
    },
    close: () => setIsOpen(false),
    containerRef,
  };
}
