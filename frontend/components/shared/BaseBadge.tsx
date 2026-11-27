import type { ReactNode } from "react";
import { LABEL_COLOR_CLASSES, type LabelColor } from "../../utils/labelColors";

export interface BaseBadgeProps {
  color: LabelColor;
  children: ReactNode;
}

/**
 * `BaseBadge` — Requirement 12.10. Shared colored pill, styled once here
 * instead of being repeated per call site (`frontend.md` Styling
 * Standards #6, "No one-off reimplementations of shared primitives").
 * Currently backs `CardDetailView`'s Label chip; `CardItem`'s/
 * `BoardFilterBar`'s own color swatches are a different shape (no text,
 * no padding) and are not instances of this pattern.
 */
export function BaseBadge({ color, children }: BaseBadgeProps) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium text-foreground ${
        LABEL_COLOR_CLASSES[color] ?? "bg-muted"
      }`}
    >
      {children}
    </span>
  );
}
