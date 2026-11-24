"use client";

import { BoardList } from "../../components/board-dashboard/BoardList";
import { CreateBoardForm } from "../../components/board-dashboard/CreateBoardForm";
import { useBoardDashboard } from "../../hooks/useBoardDashboard";

export default function BoardDashboardPage() {
  const { boards, isLoading, error, refetch, createBoard } = useBoardDashboard();

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-semibold text-foreground">Your boards</h1>
      <CreateBoardForm onCreate={createBoard} />
      <BoardList boards={boards} isLoading={isLoading} error={error} onRetry={refetch} />
    </div>
  );
}
