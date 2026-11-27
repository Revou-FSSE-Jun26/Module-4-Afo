"use client";

/**
 * `BoardsLayout` — Requirements 3, 19, 22, 23. Thin wrapper: the shared
 * header/Sidebar/guard/providers now live in `AppShell` (also used
 * directly by `/profile` and `/my-tasks`, which sit outside this
 * `app/boards/` route segment and so can't pick up this `layout.tsx`
 * through Next.js's own file-based layout nesting).
 */

import type { ReactNode } from "react";
import { AppShell } from "../../components/shared/AppShell";

export default function BoardsLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
