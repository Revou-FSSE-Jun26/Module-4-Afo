"use client";

/**
 * `ProfileForm` — Requirement 26. Renders only; fields, validation, and
 * submit logic live in `useProfileForm` (`frontend.md` Component
 * Structure #6).
 *
 * No password field is rendered here (26.5) — password changes stay on
 * `ChangePasswordForm`, reached from the Account Menu's own "Reset
 * Password" item.
 */

import { BaseButton } from "../shared/BaseButton";
import { BaseInput } from "../shared/BaseInput";
import { useProfileForm } from "../../hooks/useProfileForm";

export function ProfileForm() {
  const { name, setName, email, setEmail, fieldErrors, isSubmitting, handleSubmit } =
    useProfileForm();

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <BaseInput
        id="profile_name"
        label="Name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={fieldErrors.name}
        autoComplete="name"
      />
      <BaseInput
        id="profile_email"
        label="Email"
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={fieldErrors.email}
        autoComplete="email"
      />
      <BaseButton type="submit" disabled={isSubmitting} className="mt-2">
        {isSubmitting ? "Saving..." : "Save changes"}
      </BaseButton>
    </form>
  );
}
