"use client";

/**
 * `InviteMemberForm` — Requirements 6.2, 6.3. Renders only; fields,
 * validation, and submit logic live in `useInviteMemberForm` (`frontend.md`
 * Component Structure #6).
 */

import { BaseButton } from "../shared/BaseButton";
import { BaseInput } from "../shared/BaseInput";
import { useInviteMemberForm } from "../../hooks/useInviteMemberForm";
import type { Membership } from "../../types/membership";

export interface InviteMemberFormProps {
  onInvite: (email: string, role: "member" | "viewer") => Promise<Membership>;
}

export function InviteMemberForm({ onInvite }: InviteMemberFormProps) {
  const { email, setEmail, role, setRole, error, isSubmitting, handleSubmit } =
    useInviteMemberForm(onInvite);

  return (
    <form onSubmit={handleSubmit} className="flex items-start gap-2">
      <div className="flex-1">
        <BaseInput
          placeholder="Member email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={error}
          data-testid="invite-email-input"
          errorTestId="invite-form-error"
        />
      </div>
      <select
        value={role}
        onChange={(event) => setRole(event.target.value as "member" | "viewer")}
        data-testid="invite-role-select"
        className="rounded-md border border-border px-2 py-2 text-sm text-foreground"
      >
        <option value="member">Member</option>
        <option value="viewer">Viewer</option>
      </select>
      <BaseButton type="submit" disabled={isSubmitting} data-testid="invite-submit-button">
        {isSubmitting ? "Inviting..." : "Invite"}
      </BaseButton>
    </form>
  );
}
