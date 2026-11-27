/**
 * `/boards` — Requirement 4. The Board Dashboard now lives at `/` instead;
 * this redirects legacy/bookmarked links to it. A Server Component (no
 * `"use client"`): `redirect()` fires during render, before any client-side
 * hook in the surrounding `app/boards/layout.tsx` needs to run.
 */

import { redirect } from "next/navigation";

export default function BoardsIndexRedirect() {
  redirect("/");
}
