"use client";

/**
 * `SearchResultsPanel` — Requirements 23.2-23.4, 23.6-23.8. Renders only;
 * all state lives in `SearchContext`/`useGlobalSearch`. Rendered by
 * `SearchBar` as a child of its own ref'd wrapper, so that hook's
 * outside-click detection treats a click inside this panel as "inside"
 * the Search Bar rather than closing it.
 */

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useSearch } from "../../context/SearchContext";
import { getErrorMessage } from "../../utils/errorMessages";
import type {
  BoardSearchResult,
  CardSearchResult,
  ColumnSearchResult,
  CommentSearchResult,
} from "../../types/search";

function ResultSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="px-4 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      {children}
    </div>
  );
}

export function SearchResultsPanel() {
  const { isOpen, isLoading, error, results, retry, close } = useSearch();
  const router = useRouter();

  if (!isOpen) return null;

  function goToBoard(boardId: string) {
    router.push(`/boards/${boardId}`);
    close();
  }

  function goToCard(boardId: string, cardId: string) {
    router.push(`/boards/${boardId}?card=${cardId}`);
    close();
  }

  const totalCount =
    results.boards.length + results.columns.length + results.cards.length + results.comments.length;

  return (
    <div
      data-testid="search-results-panel"
      className="absolute left-0 right-0 top-full z-40 mt-1 max-h-96 overflow-y-auto rounded-md border border-border bg-background shadow-lg"
    >
      {isLoading && <p className="px-4 py-3 text-sm text-muted-foreground">Searching...</p>}

      {error && !isLoading && (
        <div className="px-4 py-3">
          <p className="text-sm text-destructive">{getErrorMessage(error)}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-1 text-sm font-medium text-primary hover:underline"
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && !error && totalCount === 0 && (
        <p data-testid="search-no-results" className="px-4 py-3 text-sm text-muted-foreground">
          No results found.
        </p>
      )}

      {!isLoading && !error && totalCount > 0 && (
        <div className="flex flex-col divide-y divide-border">
          {results.boards.length > 0 && (
            <ResultSection title="Boards">
              {results.boards.map((board: BoardSearchResult) => (
                <button
                  key={board.id}
                  type="button"
                  onClick={() => goToBoard(board.id)}
                  data-testid={`search-result-board-${board.id}`}
                  className="block w-full px-4 py-2 text-left hover:bg-muted"
                >
                  <p className="text-sm font-medium text-foreground">{board.name}</p>
                </button>
              ))}
            </ResultSection>
          )}

          {results.columns.length > 0 && (
            <ResultSection title="Columns">
              {results.columns.map((column: ColumnSearchResult) => (
                <button
                  key={column.id}
                  type="button"
                  onClick={() => goToBoard(column.board_id)}
                  data-testid={`search-result-column-${column.id}`}
                  className="block w-full px-4 py-2 text-left hover:bg-muted"
                >
                  <p className="text-sm font-medium text-foreground">{column.name}</p>
                  <p className="text-xs text-muted-foreground">{column.board_name}</p>
                </button>
              ))}
            </ResultSection>
          )}

          {results.cards.length > 0 && (
            <ResultSection title="Cards">
              {results.cards.map((card: CardSearchResult) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => goToCard(card.board_id, card.id)}
                  data-testid={`search-result-card-${card.id}`}
                  className="block w-full px-4 py-2 text-left hover:bg-muted"
                >
                  <p className="text-sm font-medium text-foreground">{card.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {card.column_name} · {card.board_name}
                  </p>
                </button>
              ))}
            </ResultSection>
          )}

          {results.comments.length > 0 && (
            <ResultSection title="Comments">
              {results.comments.map((comment: CommentSearchResult) => (
                <button
                  key={comment.id}
                  type="button"
                  onClick={() => goToCard(comment.board_id, comment.card_id)}
                  data-testid={`search-result-comment-${comment.id}`}
                  className="block w-full px-4 py-2 text-left hover:bg-muted"
                >
                  <p className="text-sm text-foreground">{comment.snippet}</p>
                  <p className="text-xs text-muted-foreground">
                    {comment.card_title} · {comment.column_name} · {comment.board_name}
                  </p>
                </button>
              ))}
            </ResultSection>
          )}
        </div>
      )}
    </div>
  );
}
