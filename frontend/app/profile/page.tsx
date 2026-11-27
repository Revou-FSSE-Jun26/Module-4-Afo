"use client";

/**
 * `/profile` — Requirement 26. A top-level route, not nested under
 * `app/boards/` (the Board Navigation Sidebar is scoped to `/boards/*`
 * only, so it doesn't render here). Protected via the same
 * `useAuthGuard()` every other protected page uses (26.7); this page
 * only reads `shouldRenderContent`/`user` from it and ignores the
 * BoardsLayout-specific account-menu/logout fields it also returns.
 */

import Link from "next/link";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import { LoadingState } from "../../components/shared/LoadingState";
import { ProfileForm } from "../../components/account/ProfileForm";

export default function ProfilePage() {
  const { shouldRenderContent, user } = useAuthGuard();

  if (!shouldRenderContent || !user) {
    return <LoadingState />;
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-8">
      <Link href="/boards" className="text-sm text-muted-foreground hover:text-foreground">
        &larr; Back to boards
      </Link>
      <h1 className="text-2xl font-semibold text-foreground">Your profile</h1>
      <ProfileForm />
    </div>
  );
}
