"use client";

/**
 * `useGuestRedirect` — Requirement 3.3.
 *
 * Once hydration resolves, a User with an active Session is redirected to
 * `/` (the Board Dashboard) instead of seeing the login/register form.
 * Mirrors `useAuthGuard`'s hydration-wait pattern for the opposite case.
 * Holds `GuestGuard`'s redirect effect, per `frontend.md` Component
 * Structure #6.
 */

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./useAuth";

export interface UseGuestRedirectResult {
  shouldRenderChildren: boolean;
}

export function useGuestRedirect(): UseGuestRedirectResult {
  const { user, isHydrating } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isHydrating && user) {
      router.push("/");
    }
  }, [isHydrating, user, router]);

  return { shouldRenderChildren: !isHydrating && !user };
}
