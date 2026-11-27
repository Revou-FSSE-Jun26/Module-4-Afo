"use client";

/**
 * `/` — Requirement 4 (Board Dashboard). Wrapped in the shared `AppShell`
 * (header + Board Navigation Sidebar), the same pattern `/profile` and
 * `/my-tasks` use, since this page lives outside `app/boards/` and so
 * can't pick up `app/boards/layout.tsx` through Next.js's file-based
 * layout nesting.
 *
 * Previously lived at `/boards`, which now redirects here instead
 * (`app/boards/page.tsx`) — per the user's own request to have the
 * Dashboard render at the root path rather than only being reachable by
 * a redirect from it.
 */

import { AppShell } from "../components/shared/AppShell";
import { BoardList } from "../components/board-dashboard/BoardList";
import { CreateBoardForm } from "../components/board-dashboard/CreateBoardForm";
import { useBoardDashboard } from "../hooks/useBoardDashboard";

/**
 * `useBoardDashboard` reads `BoardSummaryContext`, which `AppShell` only
 * provides to its own `children` — calling the hook directly in
 * `BoardDashboardPage` (an ancestor of `AppShell` in the tree, not a
 * descendant of its internal `BoardSummaryProvider`) throws
 * "must be used within a BoardSummaryProvider". Splitting the hook call
 * into this child component, rendered as `AppShell`'s `children`, defers
 * it until React actually mounts it inside that Provider.
 */
function DashboardContent() {
  const { boards, isLoading, error, refetch, createBoard } = useBoardDashboard();

  return (
    <div className="flex max-w-2xl flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-semibold text-foreground">Your boards</h1>
      <CreateBoardForm onCreate={createBoard} />
      <BoardList boards={boards} isLoading={isLoading} error={error} onRetry={refetch} />
    </div>
  );
}

export default function BoardDashboardPage() {
  return (
    <AppShell>
      <DashboardContent />
    </AppShell>
  );
}
