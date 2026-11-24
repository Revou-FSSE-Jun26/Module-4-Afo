"use client";

/**
 * `GuestGuard` — Requirement 3.3. Renders only; the redirect effect lives
 * in `useGuestRedirect` (`frontend.md` Component Structure #6).
 */

import type { ReactNode } from "react";
import { useGuestRedirect } from "../../hooks/useGuestRedirect";

export interface GuestGuardProps {
  children: ReactNode;
}

export function GuestGuard({ children }: GuestGuardProps) {
  const { shouldRenderChildren } = useGuestRedirect();

  if (!shouldRenderChildren) {
    return null;
  }

  return <>{children}</>;
}
