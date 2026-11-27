"use client";

/**
 * `/my-tasks` — Requirement 27. A top-level route, not nested under
 * `app/boards/`, but still wrapped in the shared `AppShell` (header +
 * Board Navigation Sidebar) so navigation stays consistent with every
 * other protected page — `AppShell` itself handles the `/login` redirect
 * for an unauthenticated visitor (27.7).
 */

import { AppShell } from "../../components/shared/AppShell";
import { useMyTasks } from "../../hooks/useMyTasks";
import { MyTasksList } from "../../components/my-tasks/MyTasksList";

export default function MyTasksPage() {
  const { groups, isLoading, error, refetch } = useMyTasks();

  return (
    <AppShell>
      <div className="flex max-w-2xl flex-col gap-6 px-4 py-8">
        <h1 className="text-2xl font-semibold text-foreground">My tasks</h1>
        <MyTasksList groups={groups} isLoading={isLoading} error={error} onRetry={refetch} />
      </div>
    </AppShell>
  );
}
