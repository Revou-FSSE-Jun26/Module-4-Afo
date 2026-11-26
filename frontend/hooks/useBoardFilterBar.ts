"use client";

/**
 * `useBoardFilterBar` — Requirement 24.1. Holds only `BoardFilterBar`'s own
 * popover open/closed state (outside-click/Escape-to-close, the same
 * pattern `useCardLabelPicker`/`useGlobalSearch` use) — the filter
 * selection itself lives in `useBoardFilters`, owned by
 * `useBoardViewController` and passed down as props.
 */

import { useEffect, useRef, useState } from "react";

export interface UseBoardFilterBarResult {
  isOpen: boolean;
  toggle: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

export function useBoardFilterBar(): UseBoardFilterBarResult {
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

  return { isOpen, toggle: () => setIsOpen((prev) => !prev), containerRef };
}
