"use client";

/**
 * `NotificationBell` — Requirement 21.3. Renders only; reads
 * `unreadCount`/`isOpen`/`toggle`/`containerRef` from `NotificationContext`
 * only (no own hook) and renders `NotificationPanel` as a child of its own
 * ref'd wrapper, the same "panel as a nested child of its own trigger's
 * ref'd container" pattern `SearchBar`/`SearchResultsPanel` use, so a
 * click inside the panel still counts as "inside" the Bell.
 */

import { useNotificationContext } from "../../context/NotificationContext";
import { NotificationPanel } from "./NotificationPanel";

export function NotificationBell() {
  const { unreadCount, isOpen, toggle, containerRef } = useNotificationContext();

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label="Notifications"
        aria-haspopup="true"
        aria-expanded={isOpen}
        data-testid="notification-bell-button"
        className="relative rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        🔔
        {unreadCount > 0 && (
          <span
            data-testid="notification-badge-count"
            className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground"
          >
            {unreadCount}
          </span>
        )}
      </button>
      <NotificationPanel />
    </div>
  );
}
