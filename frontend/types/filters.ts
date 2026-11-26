/** Backs `useBoardFilters`/`BoardFilterBar` (Requirement 24). */

export type DueDateFilterOption = "overdue" | "due_today" | "due_this_week" | "no_due_date";

/** Reserved `memberIds` ids standing in for the Member category's two computed options (R24.2). */
export const UNASSIGNED_MEMBER_ID = "unassigned";
export const ASSIGNED_TO_ME_ID = "assigned_to_me";

export interface BoardFilterSelection {
  memberIds: Set<string>;
  dueDateOptions: Set<DueDateFilterOption>;
  labelIds: Set<string>;
}
