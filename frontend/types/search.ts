/**
 * Mirrors `SearchResultSchema` and its nested `*SearchResultSchema`
 * classes (app/blueprints/search/schema.py). See requirements.md
 * Requirement 23 (Global Search).
 */

export interface BoardSearchResult {
  id: string;
  name: string;
}

export interface ColumnSearchResult {
  id: string;
  name: string;
  board_id: string;
  board_name: string;
}

export interface CardSearchResult {
  id: string;
  title: string;
  column_id: string;
  column_name: string;
  board_id: string;
  board_name: string;
}

export interface CommentSearchResult {
  id: string;
  snippet: string;
  card_id: string;
  card_title: string;
  column_id: string;
  column_name: string;
  board_id: string;
  board_name: string;
}

export interface SearchResults {
  boards: BoardSearchResult[];
  columns: ColumnSearchResult[];
  cards: CardSearchResult[];
  comments: CommentSearchResult[];
}
