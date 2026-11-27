"use client";

/**
 * `BaseModal` — Requirement 17.3.
 *
 * Full-screen (`fixed inset-0`) below the `md:` breakpoint, a centered
 * max-width panel at `md:` and above — one implementation shared by every
 * modal-style surface (Card Detail View, `ConfirmDialog`, invite dialogs)
 * instead of each reimplementing open/close, backdrop-click, and
 * Escape-to-close behavior (`frontend.md` Styling Standards #5/#6).
 */

import { useEffect, type ReactNode } from "react";

export interface BaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  testId?: string;
  closeTestId?: string;
  titleTestId?: string;
}

export function BaseModal({
  isOpen,
  onClose,
  title,
  children,
  testId,
  closeTestId,
  titleTestId,
}: BaseModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end bg-foreground/50 md:items-center md:justify-center md:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid={testId}
        onClick={(event) => event.stopPropagation()}
        className="h-full w-full overflow-y-auto bg-background p-6 md:h-auto md:max-h-[85vh] md:w-full md:max-w-lg md:rounded-lg md:shadow-lg"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          {title && (
            <h2 data-testid={titleTestId} className="text-lg font-semibold text-foreground">
              {title}
            </h2>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-testid={closeTestId}
            className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
