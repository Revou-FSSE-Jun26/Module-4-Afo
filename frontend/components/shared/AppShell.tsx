"use client";

/**
 * `AppShell` — Requirements 3, 19, 22, 23, 26, 27. Renders only; the
 * route-guard redirect, the account-menu modal toggle, and the logout
 * handler live in `useAuthGuard` (`frontend.md` Component Structure #6).
 *
 * The one persistent top bar + Board Navigation Sidebar shared by every
 * protected page — not just `/boards/*` (Requirement 22), but also
 * `/profile` (Requirement 26) and `/my-tasks` (Requirement 27), so a User
 * never loses the Sidebar/Search/Notifications/Account Menu while
 * navigating between them. Originally `app/boards/layout.tsx`'s own body
 * before `/profile`/`/my-tasks` needed the same chrome outside the
 * `app/boards/` route segment, where a Next.js `layout.tsx` can't reach
 * them; extracted here so both call sites render identical markup
 * instead of two copies. `app/boards/layout.tsx` now simply wraps its
 * `children` in this component.
 *
 * `BoardSummaryProvider`/`SearchProvider`/`NotificationProvider` are
 * mounted here (alongside the guard) so the Sidebar/Search/Notifications
 * share one Board-list fetch and one search/notification session across
 * every page that renders this shell.
 */

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import { BaseButton } from "./BaseButton";
import { BaseModal } from "./BaseModal";
import { BoardSidebar } from "./BoardSidebar";
import { LoadingState } from "./LoadingState";
import { NotificationBell } from "./NotificationBell";
import { SearchBar } from "./SearchBar";
import { UserMenu, UserMenuItem } from "./UserMenu";
import { ChangePasswordForm } from "../account/ChangePasswordForm";
import { BoardSummaryProvider } from "../../context/BoardSummaryContext";
import { NotificationProvider } from "../../context/NotificationContext";
import { SearchProvider } from "../../context/SearchContext";

export function AppShell({ children }: { children: ReactNode }) {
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
            <header className="flex flex-wrap items-center gap-4 border-b border-border px-4 py-3">
              <Link href="/" className="shrink-0 text-lg font-semibold text-foreground">
                RevoTask
              </Link>
              <div className="order-last w-full min-w-0 md:order-none md:w-auto md:max-w-md md:flex-1">
                <SearchBar />
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2">
                <NotificationBell />
                <UserMenu name={user.name}>
                  <UserMenuItem
                    onClick={() => router.push("/profile")}
                    data-testid="account-menu-profile-item"
                  >
                    Edit Profile
                  </UserMenuItem>
                  <UserMenuItem onClick={openChangePassword}>Reset Password</UserMenuItem>
                </UserMenu>
                <BaseButton
                  variant="secondary"
                  onClick={handleLogout}
                  data-testid="account-menu-logout-item"
                >
                  Log out
                </BaseButton>
              </div>
            </header>
            <div className="flex flex-1 overflow-x-auto">
              <BoardSidebar />
              <main className="min-w-[320px] flex-1">{children}</main>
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
