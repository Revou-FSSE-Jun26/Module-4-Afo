"use client";

/**
 * `ToastContext`/`ToastProvider` — Requirement 18.3.
 *
 * Holds a queue of dismissible Toasts (`{id, type, message}`) in memory.
 * `show(type, message)` appends a Toast and schedules its automatic
 * removal after a fixed duration; `dismiss(id)` removes a Toast
 * immediately and is used both by that auto-dismiss timer and by any
 * manual close control. Rendering the queue (`BaseToast`) is out of scope
 * here — Task 2.1.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

const AUTO_DISMISS_MS = 4000;

export interface Toast {
  id: string;
  type: "success" | "error";
  message: string;
}

export interface ToastContextValue {
  toasts: Toast[];
  show: (type: Toast["type"], message: string) => void;
  dismiss: (id: string) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timeoutsRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: string) => {
    const timeout = timeoutsRef.current.get(id);
    if (timeout) {
      clearTimeout(timeout);
      timeoutsRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (type: Toast["type"], message: string) => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { id, type, message }]);
      const timeout = setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
      timeoutsRef.current.set(id, timeout);
    },
    [dismiss],
  );

  // Clear any pending auto-dismiss timers on unmount so they don't fire
  // against (or leak past) an unmounted Provider.
  useEffect(() => {
    const timeouts = timeoutsRef.current;
    return () => {
      timeouts.forEach((timeout) => clearTimeout(timeout));
      timeouts.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, show, dismiss }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
