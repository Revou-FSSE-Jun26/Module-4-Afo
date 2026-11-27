"use client";

/**
 * `useNotificationPanel` — Requirements 21.4-21.7, 21.9.
 *
 * Fetches the Notification list each time the panel opens (not on every
 * render — `isOpen`-gated), and handles mark-one-read/mark-all-read and
 * Notification selection. Reads/drives `isOpen`, `unreadCount`, and
 * `decrementUnread`/`setUnreadCount` from `NotificationContext` rather
 * than owning them itself, since `NotificationBell` needs the same
 * `isOpen`/`unreadCount` state.
 *
 * Selecting a Notification marks it read first (optimistic, reverted on
 * failure — R21.9), then checks the target Board is still reachable
 * before navigating (R21.5), since a Notification can outlive the
 * requesting User's membership on the Board/Card it refers to (backend
 * R17.11) — `FORBIDDEN`/`BOARD_NOT_FOUND` from that check is exactly
 * "no longer accessible" (R21.7) and shows a Toast instead of navigating.
 */

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./useAuth";
import { useNotificationContext } from "../context/NotificationContext";
import { useToast } from "../context/ToastContext";
import { apiRequest, ApiError } from "../utils/apiClient";
import { showErrorToast } from "../utils/errorMessages";
import type { Notification } from "../types/notification";

export interface UseNotificationPanelResult {
  notifications: Notification[];
  isLoading: boolean;
  handleSelect: (notification: Notification) => void;
  handleMarkAllRead: () => void;
}

export function useNotificationPanel(): UseNotificationPanelResult {
  const { token } = useAuth();
  const { isOpen, close, unreadCount, setUnreadCount, decrementUnread } = useNotificationContext();
  const { show } = useToast();
  const router = useRouter();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsLoading(true);
    apiRequest<{ items: Notification[] }>("/api/notifications", { token })
      .then((response) => {
        if (!cancelled) setNotifications(response.items);
      })
      .catch((err: ApiError) => {
        if (!cancelled) showErrorToast(show, err); // R21.9: Toast, leave last confirmed list as-is.
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, token, show]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function handleSelect(notification: Notification) {
    const wasUnread = !notification.is_read;
    const previousNotifications = notifications;

    if (wasUnread) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n))
      );
      decrementUnread();

      try {
        await apiRequest<Notification>(`/api/notifications/${notification.id}/read`, {
          method: "PATCH",
          token,
        });
      } catch (err) {
        setNotifications(previousNotifications);
        setUnreadCount((count) => count + 1);
        showErrorToast(show, err as ApiError); // R21.9
        return;
      }
    }

    close();

    try {
      // Lightweight accessibility check (R21.5/21.7) — a Notification
      // persists after the Board/Card it refers to is deleted or the
      // User loses membership (backend R17.11), so its own fields can't
      // tell us whether navigating would still succeed.
      await apiRequest(`/api/boards/${notification.board_id}`, { token });
      router.push(
        notification.card_id
          ? `/boards/${notification.board_id}?card=${notification.card_id}`
          : `/boards/${notification.board_id}`
      );
    } catch (err) {
      const code = (err as ApiError).code;
      if (code === "BOARD_NOT_FOUND" || code === "FORBIDDEN") {
        show("error", "This board or card is no longer accessible.");
      } else {
        showErrorToast(show, err as ApiError);
      }
    }
  }

  async function handleMarkAllRead() {
    const previousNotifications = notifications;
    const previousUnreadCount = unreadCount;

    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);

    try {
      await apiRequest<void>("/api/notifications/read-all", { method: "PATCH", token });
    } catch (err) {
      setNotifications(previousNotifications);
      setUnreadCount(previousUnreadCount);
      showErrorToast(show, err as ApiError); // R21.9
    }
  }

  return { notifications, isLoading, handleSelect, handleMarkAllRead };
}
