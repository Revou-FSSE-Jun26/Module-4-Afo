"use client";

/**
 * `/profile` — Requirement 26. A top-level route, not nested under
 * `app/boards/`, but still wrapped in the shared `AppShell` (header +
 * Board Navigation Sidebar) so navigation stays consistent with every
 * other protected page — `AppShell` itself handles the `/login` redirect
 * for an unauthenticated visitor (26.7).
 */

import { AppShell } from "../../components/shared/AppShell";
import { ProfileForm } from "../../components/account/ProfileForm";

export default function ProfilePage() {
  return (
    <AppShell>
      <div className="flex max-w-md flex-col gap-6 px-4 py-8">
        <h1 className="text-2xl font-semibold text-foreground">Your profile</h1>
        <ProfileForm />
      </div>
    </AppShell>
  );
}
