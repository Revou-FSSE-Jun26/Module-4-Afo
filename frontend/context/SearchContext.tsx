"use client";

/**
 * `SearchContext`/`SearchProvider` — Requirement 23.
 *
 * Session-scoped, mounted once in `app/boards/layout.tsx` alongside
 * `BoardSummaryProvider`, so `SearchBar` and `SearchResultsPanel` share
 * one `useGlobalSearch` instance regardless of which `/boards/*` page is
 * currently rendered.
 */

import { createContext, useContext, type ReactNode } from "react";
import { useAuthContext } from "./AuthContext";
import { useGlobalSearch, type UseGlobalSearchResult } from "../hooks/useGlobalSearch";

const SearchContext = createContext<UseGlobalSearchResult | null>(null);

export function SearchProvider({ children }: { children: ReactNode }) {
  const { token } = useAuthContext();
  const value = useGlobalSearch(token);

  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>;
}

export function useSearch(): UseGlobalSearchResult {
  const ctx = useContext(SearchContext);
  if (!ctx) {
    throw new Error("useSearch must be used within a SearchProvider");
  }
  return ctx;
}
