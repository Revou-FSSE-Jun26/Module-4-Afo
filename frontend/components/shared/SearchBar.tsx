"use client";

/**
 * `SearchBar` — Requirement 23.1, 23.10. Renders only; all state lives in
 * `SearchContext`/`useGlobalSearch`. Owns the wrapping, ref'd container
 * that `useGlobalSearch`'s outside-click listener checks against, and
 * renders `SearchResultsPanel` as its child so a click inside the
 * results dropdown still counts as "inside" the Search Bar.
 */

import { useSearch } from "../../context/SearchContext";
import { SearchResultsPanel } from "./SearchResultsPanel";

export function SearchBar() {
  const { query, setQuery, containerRef } = useSearch();

  return (
    <div ref={containerRef} className="relative w-full">
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search boards, columns, cards, comments..."
        aria-label="Search"
        data-testid="search-input"
        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
      <SearchResultsPanel />
    </div>
  );
}
