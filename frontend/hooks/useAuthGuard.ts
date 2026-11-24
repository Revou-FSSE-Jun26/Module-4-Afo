"use client";

/**
 * `useAuthGuard` — Requirements 3.1, 3.2, 19.
 *
 * Every route under `/boards` requires an active Session. Waits for
 * `isHydrating` to resolve (so a reload doesn't flash a redirect before
 * `AuthContext` finishes checking `localStorage`) and redirects
 * unauthenticated visitors to `/login` without rendering the requested
 * route's content. Also holds the account-menu's "Reset Password" modal
 * toggle and the logout handler, since both live in the same persistent
 * top bar. Holds `BoardsLayout`'s logic, per `frontend.md` Component
 * Structure #6.
 */

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./useAuth";
import type { User } from "../types/auth";

export interface UseAuthGuardResult {
  user: User | null;
  shouldRenderContent: boolean;
  isChangePasswordOpen: boolean;
  openChangePassword: () => void;
  closeChangePassword: () => void;
  handleLogout: () => void;
}

export function useAuthGuard(): UseAuthGuardResult {
  const { user, isHydrating, logout } = useAuth();
  const router = useRouter();
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);

  useEffect(() => {
    if (!isHydrating && !user) {
      router.push("/login");
    }
  }, [isHydrating, user, router]);

  function handleLogout() {
    logout();
    router.push("/login");
  }

  return {
    user,
    shouldRenderContent: !isHydrating && !!user,
    isChangePasswordOpen,
    openChangePassword: () => setIsChangePasswordOpen(true),
    closeChangePassword: () => setIsChangePasswordOpen(false),
    handleLogout,
  };
}
