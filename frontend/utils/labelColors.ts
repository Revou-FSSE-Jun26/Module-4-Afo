/**
 * The Board's predefined Label color set (Requirement 12.1, 12.4), mirroring
 * `ALLOWED_LABEL_COLORS` (app/models/label.py).
 *
 * `LABEL_COLOR_CLASSES` is the one exception to `frontend.md` Styling
 * Standards #3 (semantic color roles): a Label's color is the User's own
 * data, not a UI state, so it is rendered from this fixed enum/token set
 * rather than a semantic token.
 */

export const ALLOWED_LABEL_COLORS = [
  "gray",
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
] as const;

export type LabelColor = (typeof ALLOWED_LABEL_COLORS)[number];

export const LABEL_COLOR_CLASSES: Record<LabelColor, string> = {
  gray: "bg-gray-400",
  red: "bg-red-500",
  orange: "bg-orange-500",
  yellow: "bg-yellow-400",
  green: "bg-green-500",
  blue: "bg-blue-500",
  purple: "bg-purple-500",
};

export function isAllowedLabelColor(color: string): color is LabelColor {
  return (ALLOWED_LABEL_COLORS as readonly string[]).includes(color);
}
