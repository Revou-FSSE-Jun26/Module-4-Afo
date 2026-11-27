"use client";

/**
 * `BoardsLayout` — Requirements 3.1, 3.2, 19, 22, 23. Renders only; the
 * route-guard redirect, the account-menu modal toggle, and the logout
 * handler live in `useAuthGuard` (`frontend.md` Component Structure #6).
 *
 * Renders the one persistent top bar shared by every `/boards/*` page,
 * holding the Search Bar (Requirement 23.1), the logout control
 * (Requirement 3.1), and the account menu (Requirement 19 — the User's
 * name, opening "Reset Password") so none of these need repeating on the
 * Dashboard and every Board page separately. The logout control stays a
 * separate, always-visible button rather than moving into the account
 * menu, per the user's own choice when this feature was scoped.
 *
 * `BoardSummaryProvider` and `SearchProvider` are mounted here (alongside
 * `AuthGuard`) so the Board Navigation Sidebar (Requirement 22) and
 * Search (Requirement 23) share one Board-list fetch and one search
 * session across every `/boards/*` page, the same way a session-scoped
 * Notification feature would be mounted at this level.
 */

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import { BaseButton } from "../../components/shared/BaseButton";
import { BaseModal } from "../../components/shared/BaseModal";
import { BoardSidebar } from "../../components/shared/BoardSidebar";
import { LoadingState } from "../../components/shared/LoadingState";
import { NotificationBell } from "../../components/shared/NotificationBell";
import { SearchBar } from "../../components/shared/SearchBar";
import { UserMenu, UserMenuItem } from "../../components/shared/UserMenu";
import { ChangePasswordForm } from "../../components/account/ChangePasswordForm";
import { BoardSummaryProvider } from "../../context/BoardSummaryContext";
import { NotificationProvider } from "../../context/NotificationContext";
import { SearchProvider } from "../../context/SearchContext";

export default function BoardsLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const {
    user,
    shouldRenderContent,
    isChangePasswordOpen,
    openChangePassword,
    closeChangePassword,
    handleLogout,
  } = useAuthGuard();

  if (!shouldRenderContent || !user) {
    return <LoadingState />;
  }

  return (
    <BoardSummaryProvider>
      <SearchProvider>
        <NotificationProvider>
          <div className="flex min-h-screen flex-col">
            <header className="flex items-center gap-4 border-b border-border px-4 py-3">
              <Link href="/boards" className="shrink-0 text-lg font-semibold text-foreground">
                RevoTask
              </Link>
              <div className="max-w-md flex-1">
                <SearchBar />
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2">
                <NotificationBell />
                <UserMenu name={user.name}>
                  <UserMenuItem onClick={() => router.push("/profile")}>Edit Profile</UserMenuItem>
                  <UserMenuItem onClick={openChangePassword}>Reset Password</UserMenuItem>
                </UserMenu>
                <BaseButton variant="secondary" onClick={handleLogout}>
                  Log out
                </BaseButton>
              </div>
            </header>
            <div className="flex flex-1">
              <BoardSidebar />
              <main className="min-w-0 flex-1">{children}</main>
            </div>
            <BaseModal isOpen={isChangePasswordOpen} onClose={closeChangePassword} title="Reset Password">
              <ChangePasswordForm onSuccess={closeChangePassword} />
            </BaseModal>
          </div>
        </NotificationProvider>
      </SearchProvider>
    </BoardSummaryProvider>
  );
}
