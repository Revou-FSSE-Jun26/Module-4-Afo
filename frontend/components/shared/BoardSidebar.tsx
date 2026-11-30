"use client";

/**
 * `BoardSidebar` — Requirement 22 (plus a fixed "My Tasks" link,
 * Requirement 27.6). Renders only; collapse/toggle state,
 * active-Board derivation, and the create-Board modal's open state live
 * in `useBoardSidebar` (`frontend.md` Component Structure #6).
 *
 * Reads the shared `BoardSummaryContext` list (also used by
 * `useBoardDashboard`) so a Board created, renamed, or deleted from
 * either surface is reflected here without a second fetch (22.7).
 *
 * Always rendered as an inline column (no overlay/backdrop at any
 * breakpoint); minimizing (22.8, 22.9) animates its own width between
 * `16rem` (expanded) and `52px` (collapsed — a narrow icon rail, not
 * hidden entirely) via a CSS `width` transition, per the user's own
 * reference snippet. Labels inside the collapsed rail are hidden with
 * `hidden` rather than faded, so they disappear instantly while the
 * width keeps animating — same effect as the reference snippet's
 * `.collapsed .nav-label { display: none; }`. `whitespace-nowrap` on
 * each label stops it from wrapping mid-transition.
 *
 * Visual style (icon + label rows, a boxed chevron toggle) follows a
 * reference screenshot the user supplied; every Board row uses the same
 * fixed board glyph (`BoardIcon` below) rather than a per-Board initial,
 * matching that reference's one-icon-per-row-type look. These icons are
 * inline SVG — no icon package is installed in this project — kept local
 * to this file since nothing else needs them yet.
 */

import Link from "next/link";
import { BaseModal } from "./BaseModal";
import { ErrorState } from "./ErrorState";
import { LoadingState } from "./LoadingState";
import { CreateBoardForm } from "../board-dashboard/CreateBoardForm";
import { useBoardSidebar } from "../../hooks/useBoardSidebar";
import { getErrorMessage } from "../../utils/errorMessages";

function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      {direction === "left" ? <path d="M15 18l-6-6 6-6" /> : <path d="M9 18l6-6-6-6" />}
    </svg>
  );
}

function BoardIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5 shrink-0"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="9" y1="4" x2="9" y2="20" />
      <line x1="15" y1="4" x2="15" y2="20" />
    </svg>
  );
}

function TaskIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5 shrink-0"
      aria-hidden="true"
    >
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5 shrink-0"
      aria-hidden="true"
    >
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

export function BoardSidebar() {
  const {
    boards,
    isLoading,
    error,
    refresh,
    activeBoardId,
    isOpen,
    toggle,
    isCreateFormOpen,
    openCreateForm,
    closeCreateForm,
    createBoard,
  } = useBoardSidebar();

  return (
    <>
      <aside
        className={`sticky left-0 z-10 flex shrink-0 flex-col gap-4 overflow-y-auto border-r border-border bg-background p-4 transition-[width] duration-200 ease-out ${
          isOpen ? "w-64" : "w-[52px] items-center px-2"
        }`}
      >
        <div className={`flex items-center ${isOpen ? "justify-between" : "flex-col gap-2"}`}>
          <h2 className={`whitespace-nowrap text-lg font-semibold text-muted-foreground ${isOpen ? "" : "hidden"}`}>
            Boards
          </h2>
          <button
            type="button"
            onClick={toggle}
            aria-label={isOpen ? "Minimize sidebar" : "Expand sidebar"}
            title={isOpen ? "Minimize sidebar" : "Expand sidebar"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border text-foreground hover:bg-muted"
          >
            <ChevronIcon direction={isOpen ? "left" : "right"} />
          </button>
        </div>

        <Link
          href="/my-tasks"
          title="My Tasks"
          className={`flex items-center gap-3 rounded-lg text-base font-medium text-foreground hover:bg-muted ${
            isOpen ? "px-2 py-2.5" : "justify-center px-0 py-2.5"
          }`}
        >
          <TaskIcon />
          <span className={`whitespace-nowrap ${isOpen ? "" : "hidden"}`}>My Tasks</span>
        </Link>

        {isOpen && isLoading && <LoadingState message="Loading boards..." />}
        {isOpen && error && <ErrorState message={getErrorMessage(error)} onRetry={refresh} />}
        {isOpen && !isLoading && !error && boards.length === 0 && (
          <p className="whitespace-nowrap text-sm text-muted-foreground">
            You don&apos;t belong to any boards yet. Create one to get started.
          </p>
        )}

        <nav className="flex w-full flex-col gap-1">
          {!isLoading &&
            !error &&
            boards.map((board) => {
              const isActive = board.id === activeBoardId;
              return (
                <Link
                  key={board.id}
                  href={`/boards/${board.id}`}
                  aria-current={isActive ? "page" : undefined}
                  title={board.name}
                  className={`flex items-center gap-3 rounded-lg text-base font-medium ${
                    isOpen ? "px-2 py-2.5" : "justify-center px-0 py-2.5"
                  } ${isActive ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"}`}
                >
                  <BoardIcon />
                  <span className={`whitespace-nowrap ${isOpen ? "" : "hidden"}`}>{board.name}</span>
                </Link>
              );
            })}

          <button
            type="button"
            onClick={openCreateForm}
            title="Create board"
            className={`flex items-center gap-3 rounded-lg text-base font-medium text-muted-foreground hover:bg-muted hover:text-foreground ${
              isOpen ? "px-2 py-2.5" : "justify-center px-0 py-2.5"
            }`}
          >
            <PlusIcon />
            <span className={`whitespace-nowrap ${isOpen ? "" : "hidden"}`}>Create board</span>
          </button>
        </nav>
      </aside>

      <BaseModal isOpen={isCreateFormOpen} onClose={closeCreateForm} title="Create board">
        <CreateBoardForm onCreate={createBoard} />
      </BaseModal>
    </>
  );
}
