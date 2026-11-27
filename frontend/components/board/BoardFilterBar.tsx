"use client";

/**
 * `BoardFilterBar` — Requirement 24. Renders only; the popover
 * open/closed state lives in `useBoardFilterBar`, the filter selection
 * itself in `useBoardFilters` (owned by `useBoardViewController`, passed
 * down as props since `BoardColumn` also needs the same `isCardVisible`
 * result).
 *
 * Renders identically for every Role (R24.1) — it shows no mutating
 * control, so there is no `canEdit`/`myRole` check here, unlike every
 * other Board-page feature component.
 */

import { useBoard } from "../../context/BoardContext";
import { useBoardFilterBar } from "../../hooks/useBoardFilterBar";
import { LABEL_COLOR_CLASSES, type LabelColor } from "../../utils/labelColors";
import type { BoardFilterSelection } from "../../types/filters";
import {
  ASSIGNED_TO_ME_ID,
  UNASSIGNED_MEMBER_ID,
  type DueDateFilterOption,
} from "../../types/filters";

const DUE_DATE_OPTIONS: Array<{ value: DueDateFilterOption; label: string }> = [
  { value: "overdue", label: "Overdue" },
  { value: "due_today", label: "Due today" },
  { value: "due_this_week", label: "Due this week" },
  { value: "no_due_date", label: "No due date" },
];

export interface BoardFilterBarProps {
  selection: BoardFilterSelection;
  onToggleMember: (memberId: string) => void;
  onToggleDueDateOption: (option: DueDateFilterOption) => void;
  onToggleLabel: (labelId: string) => void;
  onClear: () => void;
  activeFilterCount: number;
}

export function BoardFilterBar({
  selection,
  onToggleMember,
  onToggleDueDateOption,
  onToggleLabel,
  onClear,
  activeFilterCount,
}: BoardFilterBarProps) {
  const { labels, members } = useBoard();
  const { isOpen, toggle, containerRef } = useBoardFilterBar();

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="true"
        aria-expanded={isOpen}
        data-testid="filter-trigger-button"
        className="relative rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        Filter
        {activeFilterCount > 0 && (
          <span
            data-testid="filter-active-count"
            className="ml-1 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground"
          >
            {activeFilterCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full z-40 mt-1 w-72 max-h-96 overflow-y-auto rounded-md border border-border bg-background p-3 shadow-lg">
          <div className="flex items-center justify-between pb-2">
            <p className="text-sm font-semibold text-foreground">Filters</p>
            <button
              type="button"
              onClick={onClear}
              data-testid="filter-clear-button"
              className="text-xs font-medium text-primary hover:underline"
            >
              Clear filters
            </button>
          </div>

          <fieldset className="border-t border-border pt-2">
            <legend className="px-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Member
            </legend>
            <label className="flex items-center gap-2 py-1 text-sm text-foreground">
              <input
                type="checkbox"
                checked={selection.memberIds.has(UNASSIGNED_MEMBER_ID)}
                onChange={() => onToggleMember(UNASSIGNED_MEMBER_ID)}
                data-testid="filter-member-no-member"
              />
              No member
            </label>
            <label className="flex items-center gap-2 py-1 text-sm text-foreground">
              <input
                type="checkbox"
                checked={selection.memberIds.has(ASSIGNED_TO_ME_ID)}
                onChange={() => onToggleMember(ASSIGNED_TO_ME_ID)}
                data-testid="filter-member-assigned-to-me"
              />
              Assigned to me
            </label>
            {members.map((member) => (
              <label
                key={member.user_id}
                className="flex items-center gap-2 py-1 text-sm text-foreground"
              >
                <input
                  type="checkbox"
                  checked={selection.memberIds.has(member.user_id)}
                  onChange={() => onToggleMember(member.user_id)}
                  data-testid={`filter-member-${member.user_id}`}
                />
                {member.name}
              </label>
            ))}
          </fieldset>

          <fieldset className="border-t border-border pt-2 mt-2">
            <legend className="px-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Due date
            </legend>
            {DUE_DATE_OPTIONS.map((option) => (
              <label
                key={option.value}
                className="flex items-center gap-2 py-1 text-sm text-foreground"
              >
                <input
                  type="checkbox"
                  checked={selection.dueDateOptions.has(option.value)}
                  onChange={() => onToggleDueDateOption(option.value)}
                  data-testid={`filter-duedate-${option.value}`}
                />
                {option.label}
              </label>
            ))}
          </fieldset>

          <fieldset className="border-t border-border pt-2 mt-2">
            <legend className="px-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Label
            </legend>
            {labels.length === 0 && (
              <p className="py-1 text-sm text-muted-foreground">No labels on this Board.</p>
            )}
            {labels.map((label) => (
              <label key={label.id} className="flex items-center gap-2 py-1 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={selection.labelIds.has(label.id)}
                  onChange={() => onToggleLabel(label.id)}
                  data-testid={`filter-label-${label.id}`}
                />
                <span
                  className={`h-3 w-3 rounded-full ${LABEL_COLOR_CLASSES[label.color as LabelColor] ?? "bg-muted"}`}
                />
                {label.name}
              </label>
            ))}
          </fieldset>
        </div>
      )}
    </div>
  );
}
