"use client";

/**
 * `NotificationContext`/`NotificationProvider` — Requirement 21.
 *
 * Session-scoped, mounted once in `app/boards/layout.tsx` alongside
 * `BoardSummaryProvider`/`SearchProvider`, so `NotificationBell` and
 * `NotificationPanel` share one polling timer and one popover-open state
 * regardless of which `/boards/*` page is currently rendered.
 *
 * Combines `useNotificationPolling`'s unread-count state with the Panel's
 * own open/closed + outside-click/Escape-to-close state (the same pattern
 * `useGlobalSearch`/`useCardLabelPicker` use) — the latter lives here,
 * not in a separate hook, since `NotificationBell` (the button) and
 * `NotificationPanel` (the dropdown) are two components that both need to
 * read/drive the same `isOpen` flag.
 */

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuthContext } from "./AuthContext";
import { useNotificationPolling, type UseNotificationPollingResult } from "../hooks/useNotificationPolling";

export interface NotificationContextValue extends UseNotificationPollingResult {
  isOpen: boolean;
  toggle: () => void;
  close: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { token } = useAuthContext();
  const polling = useNotificationPolling(token);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }
    function handleOutsideClick(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isOpen]);

  return (
    <NotificationContext.Provider
      value={{
        ...polling,
        isOpen,
        toggle: () => setIsOpen((prev) => !prev),
        close: () => setIsOpen(false),
        containerRef,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotificationContext(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error("useNotificationContext must be used within a NotificationProvider");
  }
  return ctx;
}
