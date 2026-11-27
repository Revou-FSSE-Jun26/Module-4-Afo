"use client";

/**
 * `MemberPanel` — Requirement 6. Renders only; the fetch, mutations, and
 * removal-confirmation state live in `useBoardMembers` (`frontend.md`
 * Component Structure #6).
 *
 * Invite/role-change/remove controls render only for the `owner` Role
 * (Requirement 6.7); other Roles see the same list read-only.
 */

import { BaseButton } from "../shared/BaseButton";
import { ConfirmDialog } from "../shared/ConfirmDialog";
import { ErrorState } from "../shared/ErrorState";
import { LoadingState } from "../shared/LoadingState";
import { InviteMemberForm } from "./InviteMemberForm";
import { useBoard } from "../../context/BoardContext";
import { useBoardMembers } from "../../hooks/useBoardMembers";
import { getErrorMessage } from "../../utils/errorMessages";
import { canManageMembers } from "../../utils/permissions";

const ASSIGNABLE_ROLES: Array<"member" | "viewer"> = ["member", "viewer"];

export function MemberPanel() {
  const { myRole } = useBoard();
  const canManage = canManageMembers(myRole);
  const {
    members,
    isLoading,
    error,
    refetch,
    handleInvite,
    handleChangeRole,
    removalTarget,
    requestRemoval,
    cancelRemoval,
    isRemoving,
    handleConfirmRemove,
  } = useBoardMembers();

  if (isLoading) return <LoadingState message="Loading members..." />;
  if (error) return <ErrorState message={getErrorMessage(error)} onRetry={refetch} />;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-foreground">Members</h2>
      {canManage && <InviteMemberForm onInvite={handleInvite} />}
      <ul className="flex flex-col gap-2">
        {members.map((member) => (
          <li
            key={member.user_id}
            data-testid={`member-item-${member.user_id}`}
            className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
          >
            <div>
              <p className="text-sm font-medium text-foreground">{member.name}</p>
              <p className="text-xs text-muted-foreground">{member.email}</p>
            </div>
            {canManage && member.role !== "owner" ? (
              <div className="flex items-center gap-2">
                <select
                  value={member.role}
                  onChange={(event) =>
                    handleChangeRole(member.user_id, event.target.value as "member" | "viewer")
                  }
                  data-testid={`member-role-select-${member.user_id}`}
                  className="rounded-md border border-border px-2 py-1 text-sm text-foreground"
                >
                  {ASSIGNABLE_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
                <BaseButton
                  variant="destructive"
                  onClick={() => requestRemoval(member)}
                  data-testid={`member-remove-button-${member.user_id}`}
                >
                  Remove
                </BaseButton>
              </div>
            ) : (
              <span className="text-xs font-medium uppercase text-muted-foreground">
                {member.role}
              </span>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        isOpen={removalTarget !== null}
        title="Remove member"
        message={`Remove ${removalTarget?.name ?? ""} from this board?`}
        confirmLabel={isRemoving ? "Removing..." : "Remove"}
        isDestructive
        onConfirm={handleConfirmRemove}
        onCancel={cancelRemoval}
      />
    </div>
  );
}
