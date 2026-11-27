"use client";

/**
 * `NotificationPanel` — Requirements 21.4-21.7, 21.9. Renders only; all
 * state lives in `NotificationContext` (open/closed) and
 * `useNotificationPanel` (the list, mark-read/mark-all-read). Rendered by
 * `NotificationBell` as a child of its own ref'd wrapper — see that
 * file's doc comment.
 */

import { useNotificationContext } from "../../context/NotificationContext";
import { useNotificationPanel } from "../../hooks/useNotificationPanel";
import { formatRelativeTime } from "../../utils/dateUtils";

export function NotificationPanel() {
  const { isOpen } = useNotificationContext();
  const { notifications, isLoading, handleSelect, handleMarkAllRead } = useNotificationPanel();

  if (!isOpen) return null;

  return (
    <div
      data-testid="notification-panel"
      className="absolute right-0 top-full z-40 mt-1 max-h-96 w-80 overflow-y-auto rounded-md border border-border bg-background shadow-lg"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <p className="text-sm font-semibold text-foreground">Notifications</p>
        <button
          type="button"
          onClick={handleMarkAllRead}
          data-testid="notification-mark-all-read-button"
          className="text-xs font-medium text-primary hover:underline"
        >
          Mark all as read
        </button>
      </div>

      {isLoading && <p className="px-4 py-3 text-sm text-muted-foreground">Loading...</p>}

      {!isLoading && notifications.length === 0 && (
        <p className="px-4 py-3 text-sm text-muted-foreground">No notifications.</p>
      )}

      {!isLoading && notifications.length > 0 && (
        <ul className="divide-y divide-border">
          {notifications.map((notification) => (
            <li key={notification.id}>
              <button
                type="button"
                onClick={() => handleSelect(notification)}
                data-testid={`notification-item-${notification.id}`}
                className="block w-full px-4 py-2 text-left hover:bg-muted"
              >
                <p className="flex items-start gap-2 text-sm text-foreground">
                  {!notification.is_read && (
                    <span
                      aria-hidden
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                    />
                  )}
                  <span className={notification.is_read ? "" : "font-semibold"}>
                    {notification.message}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatRelativeTime(notification.created_at)}
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
