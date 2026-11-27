"use client";

/**
 * `UserMenu` — Requirement 19.1, 19.2.
 *
 * Displays the Session's User name as a button; clicking it opens a
 * `role="menu"` panel rendering `children` (its menu items), closed again
 * on an outside click, on `Escape` (mirroring `BaseModal`'s own
 * Escape-listener pattern), or when a menu item itself closes it. Takes
 * its items as `children` rather than a fixed prop so a future item
 * (beyond the initial "Reset Password") doesn't require changing this
 * component.
 */

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

export interface UserMenuProps {
  name: string;
  children: ReactNode;
}

export function UserMenu({ name, children }: UserMenuProps) {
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
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        data-testid="account-menu-button"
        className="rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {name}
      </button>
      {isOpen && (
        <div
          role="menu"
          aria-label={`${name} account menu`}
          onClick={() => setIsOpen(false)}
          className="absolute right-0 top-full z-40 mt-1 min-w-[10rem] rounded-md border border-border bg-background py-1 shadow-lg"
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** A single `UserMenu` item, styled consistently for every menu item. */
export function UserMenuItem({
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      role="menuitem"
      className={`block w-full px-4 py-2 text-left text-sm text-foreground hover:bg-muted ${className}`}
      {...rest}
    />
  );
}
