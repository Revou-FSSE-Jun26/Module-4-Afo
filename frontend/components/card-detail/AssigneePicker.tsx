"use client";

/**
 * `AssigneePicker` — Requirements 20.1-20.5. Renders only; the live
 * Assignee/member data and the optimistic update live in
 * `useCardAssigneePicker`.
 *
 * Rendered inside `CardDetailView` for every Role so the current
 * Assignee's name is always visible (R20.4); only `owner`/`member` get
 * the `<select>` itself — `viewer` sees the same name as plain read-only
 * text and never the control (R20.5).
 */

import { useCardAssigneePicker } from "../../hooks/useCardAssigneePicker";

export interface AssigneePickerProps {
  columnId: string;
  cardId: string;
  canEdit: boolean;
}

export function AssigneePicker({ columnId, cardId, canEdit }: AssigneePickerProps) {
  const { members, assigneeId, setAssignee } = useCardAssigneePicker(columnId, cardId);
  const assignee = members.find((member) => member.user_id === assigneeId);

  if (!canEdit) {
    return (
      <p className="text-sm text-muted-foreground">
        Assignee: {assignee ? assignee.name : "Unassigned"}
      </p>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor="card-assignee" className="text-sm font-medium text-foreground">
        Assignee
      </label>
      <select
        id="card-assignee"
        value={assigneeId ?? ""}
        onChange={(event) => setAssignee(event.target.value)}
        data-testid="card-assignee-select"
        className="rounded-md border border-border px-2 py-1 text-sm text-foreground"
      >
        <option value="">Unassigned</option>
        {members.map((member) => (
          <option key={member.user_id} value={member.user_id}>
            {member.name}
          </option>
        ))}
      </select>
    </div>
  );
}
