"use client";

/**
 * `useBoardMembers` — Requirement 6.
 *
 * Fetches and mutates the Board's member list. Membership is not part of
 * `BoardContext`/`useBoardDnd` (Task 1.13 scopes that hook to Board
 * content — Columns, Cards, Labels — not Membership), so this hook owns
 * its own fetch-on-mount and mutation state, the same shape as
 * `useBoard`'s/`useBoardDashboard`'s hooks but kept local since nothing
 * else on the Board page needs the member list.
 *
 * Holds `MemberPanel`'s fetch, invite/change-role/remove mutations, and
 * removal-confirmation state, per `frontend.md` Component Structure #6.
 */

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./useAuth";
import { useBoard } from "../context/BoardContext";
import { useToast } from "../context/ToastContext";
import { apiRequest, ApiError } from "../utils/apiClient";
import { showErrorToast } from "../utils/errorMessages";
import type { Membership } from "../types/membership";

export interface UseBoardMembersResult {
  members: Membership[];
  isLoading: boolean;
  error: ApiError | null;
  refetch: () => void;
  handleInvite: (email: string, role: "member" | "viewer") => Promise<Membership>;
  handleChangeRole: (userId: string, role: "member" | "viewer") => void;
  removalTarget: Membership | null;
  requestRemoval: (member: Membership) => void;
  cancelRemoval: () => void;
  isRemoving: boolean;
  handleConfirmRemove: () => void;
}

export function useBoardMembers(): UseBoardMembersResult {
  const { token } = useAuth();
  const { boardId } = useBoard();
  const { show } = useToast();

  const [members, setMembers] = useState<Membership[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [removalTarget, setRemovalTarget] = useState<Membership | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const fetchMembers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await apiRequest<Membership[]>(`/api/boards/${boardId}/members`, { token });
      setMembers(list);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setIsLoading(false);
    }
  }, [boardId, token]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function handleInvite(email: string, role: "member" | "viewer"): Promise<Membership> {
    const created = await apiRequest<Membership>(`/api/boards/${boardId}/members`, {
      method: "POST",
      token,
      body: { email, role },
    });
    // `invite_member`'s response dumps the raw membership row, which (per
    // live testing against the backend) is missing `name`/`email` — only
    // the list endpoint's rows carry those (its service joins through
    // `User`). Re-fetching here instead of appending `created` directly
    // keeps the rendered row from showing a blank name/email until the
    // next unrelated refetch.
    await fetchMembers();
    return created;
  }

  async function handleChangeRole(userId: string, role: "member" | "viewer") {
    const previous = members;
    setMembers((prev) =>
      prev.map((member) => (member.user_id === userId ? { ...member, role } : member))
    );
    try {
      const updated = await apiRequest<Membership>(
        `/api/boards/${boardId}/members/${userId}`,
        { method: "PATCH", token, body: { role } }
      );
      // Confirmed against a running backend (Task 2.16): this response
      // is missing `name`/`email` (only the list endpoint's rows carry
      // those). Merge in just the confirmed `role` rather than
      // replacing the whole row, so the member's name/email don't go
      // blank.
      setMembers((prev) =>
        prev.map((member) => (member.user_id === userId ? { ...member, role: updated.role } : member))
      );
    } catch (err) {
      setMembers(previous);
      showErrorToast(show, err as ApiError);
    }
  }

  async function handleConfirmRemove() {
    if (!removalTarget) return;
    const previous = members;
    const target = removalTarget;

    setIsRemoving(true);
    setMembers((prev) => prev.filter((member) => member.user_id !== target.user_id));
    try {
      await apiRequest<void>(`/api/boards/${boardId}/members/${target.user_id}`, {
        method: "DELETE",
        token,
      });
    } catch (err) {
      setMembers(previous);
      showErrorToast(show, err as ApiError);
    } finally {
      setIsRemoving(false);
      setRemovalTarget(null);
    }
  }

  return {
    members,
    isLoading,
    error,
    refetch: fetchMembers,
    handleInvite,
    handleChangeRole,
    removalTarget,
    requestRemoval: setRemovalTarget,
    cancelRemoval: () => setRemovalTarget(null),
    isRemoving,
    handleConfirmRemove,
  };
}
