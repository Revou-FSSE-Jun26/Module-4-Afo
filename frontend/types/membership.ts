/**
 * Mirrors `MembershipResponseSchema` (app/blueprints/memberships/schema.py).
 *
 * `Role` is the shared union type used wherever a Board Role is read or
 * checked (design.md "Role derivation"); `joined_at` is sourced from the
 * membership's `created_at` column but dumped under the `joined_at` key.
 */

export type Role = "owner" | "member" | "viewer";

export interface Membership {
  user_id: string;
  name: string;
  email: string;
  role: Role;
  joined_at: string;
}
