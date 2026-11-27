"use client";

/**
 * `BaseToast` — Requirement 18.3.
 *
 * Renders `ToastContext`'s queue. Mounted once, in `app/layout.tsx`, so
 * every page shares the same Toast surface rather than each page
 * rendering its own.
 */

import { useToast } from "../../context/ToastContext";

export function BaseToast() {
  const { toasts, dismiss } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 md:inset-x-auto md:right-4 md:w-80">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          data-testid={`toast-${toast.id}`}
          className={`flex items-start justify-between gap-3 rounded-md px-4 py-3 text-sm shadow-lg ${
            toast.type === "success"
              ? "bg-success text-success-foreground"
              : "bg-destructive text-destructive-foreground"
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            aria-label="Dismiss notification"
            data-testid={`toast-dismiss-button-${toast.id}`}
            className="shrink-0 text-lg leading-none opacity-80 hover:opacity-100"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
