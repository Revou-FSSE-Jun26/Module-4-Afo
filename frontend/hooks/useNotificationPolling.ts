"use client";

/**
 * `useNotificationPolling` — Requirements 21.1, 21.2, 21.8.
 *
 * Owns the single recurring timer that polls the unread-Notification-count
 * endpoint every 30 seconds while a Session is active. A `token` change
 * (login, logout, token-expiry-triggered redirect) tears down the previous
 * interval before a new one (if any) starts, via the effect's own
 * cleanup — the same cancellation shape `useGlobalSearch`'s debounce timer
 * uses. A `cancelled` flag guards an in-flight poll started under a
 * since-ended Session from applying its result after the fact.
 *
 * A background poll failure leaves the last successfully polled count
 * displayed, with no Toast, and simply lets the next scheduled interval
 * retry (R21.8) — there is no error state here for callers to show.
 */

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { apiRequest } from "../utils/apiClient";

const POLL_INTERVAL_MS = 30_000;

export interface UseNotificationPollingResult {
  unreadCount: number;
  setUnreadCount: Dispatch<SetStateAction<number>>;
  decrementUnread: () => void;
}

export function useNotificationPolling(token: string | null): UseNotificationPollingResult {
  const [unreadCount, setUnreadCount] = useState(0);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!token) {
      setUnreadCount(0);
      return;
    }

    let cancelled = false;

    async function poll() {
      try {
        const { unread_count } = await apiRequest<{ unread_count: number }>(
          "/api/notifications/unread-count",
          { token }
        );
        if (!cancelled) setUnreadCount(unread_count);
      } catch {
        // R21.8: no Toast, keep the last displayed count, retry next interval.
      }
    }

    poll();
    const intervalId = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [token]);
  /* eslint-enable react-hooks/set-state-in-effect */

  return {
    unreadCount,
    setUnreadCount,
    decrementUnread: () => setUnreadCount((prev) => Math.max(0, prev - 1)),
  };
}
