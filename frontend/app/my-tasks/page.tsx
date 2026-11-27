"use client";

/**
 * `/my-tasks` — Requirement 27. A top-level route, not nested under
 * `app/boards/`, same reasoning as `/profile`. Protected via the same
 * `useAuthGuard()` every other protected page uses (27.7).
 */

import Link from "next/link";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import { useMyTasks } from "../../hooks/useMyTasks";
import { LoadingState } from "../../components/shared/LoadingState";
import { MyTasksList } from "../../components/my-tasks/MyTasksList";

export default function MyTasksPage() {
  const { shouldRenderContent, user } = useAuthGuard();
  const { groups, isLoading, error, refetch } = useMyTasks();

  if (!shouldRenderContent || !user) {
    return <LoadingState />;
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
      <Link href="/boards" className="text-sm text-muted-foreground hover:text-foreground">
        &larr; Back to boards
      </Link>
      <h1 className="text-2xl font-semibold text-foreground">My tasks</h1>
      <MyTasksList groups={groups} isLoading={isLoading} error={error} onRetry={refetch} />
    </div>
  );
}
