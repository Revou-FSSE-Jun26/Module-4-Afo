"use client";

/**
 * `AuthContext`/`AuthProvider` — Requirements 2, 3, 26.
 *
 * Holds the current Session (`user`/`token`) in memory, persists it to
 * `localStorage["revotask_session"]` on `login()`, and restores it on
 * mount if the stored token's `exp` claim is still in the future
 * (Requirement 2.4) — otherwise clears the stored Session and leaves the
 * User unauthenticated (Requirement 2.5).
 *
 * Also registers itself as `apiClient`'s global 401 handler on mount: any
 * `apiRequest` call that gets back an `AUTHENTICATION_REQUIRED` error logs
 * the User out and redirects to `/login` (Requirement 2.6).
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { registerUnauthorizedHandler } from "../utils/apiClient";
import type { User } from "../types/auth";

const SESSION_STORAGE_KEY = "revotask_session";

interface StoredSession {
  token: string;
  user: User;
}

export interface AuthContextValue {
  user: User | null;
  token: string | null;
  isHydrating: boolean;
  login: (user: User, token: string) => void;
  /**
   * Updates the Session's `user` only, leaving `token` (and its expiry)
   * untouched — unlike `login`, which always sets both together. Used by
   * `useAuth.updateProfile` (Requirement 26), since a profile update
   * returns an updated User but no new token.
   */
  updateUser: (user: User) => void;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Decodes a JWT's payload segment and returns its `exp` claim in
 * milliseconds since epoch, with no signature verification — a local,
 * best-effort "is this obviously expired" check only. Returns `null` for a
 * malformed token, or one whose payload has no numeric `exp` claim, so
 * callers treat it as unusable rather than as "never expires".
 */
export function decodeExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isHydrating, setIsHydrating] = useState(true);
  const router = useRouter();

  const login = useCallback((nextUser: User, nextToken: string) => {
    const session: StoredSession = { token: nextToken, user: nextUser };
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    setUser(nextUser);
    setToken(nextToken);
  }, []);

  const updateUser = useCallback(
    (nextUser: User) => {
      if (token) {
        const session: StoredSession = { token, user: nextUser };
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      }
      setUser(nextUser);
    },
    [token]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    setUser(null);
    setToken(null);
  }, []);

  // Hydrate from localStorage on mount (Requirements 2.4, 2.5). Reading
  // localStorage must happen client-side only, so this cannot be computed
  // during render (which also runs on the server) — an effect is the
  // correct place for this one-time, external-storage sync.
  useEffect(() => {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    let hydrated: StoredSession | null = null;
    if (raw) {
      try {
        const stored: StoredSession = JSON.parse(raw);
        const expiry = decodeExpiry(stored.token);
        if (expiry !== null && expiry > Date.now()) {
          hydrated = stored;
        } else {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        }
      } catch {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    }
    // One-time hydration from an external store (localStorage) that cannot
    // be read during render; see "Session persistence and token expiry" in
    // design.md.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (hydrated) {
      setUser(hydrated.user);
      setToken(hydrated.token);
    }
    setIsHydrating(false);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Register the global 401 handler (Requirement 2.6).
  useEffect(() => {
    registerUnauthorizedHandler(() => {
      logout();
      router.push("/login");
    });
  }, [logout, router]);

  return (
    <AuthContext.Provider value={{ user, token, isHydrating, login, updateUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Internal helper used by `AuthProvider` consumers within this task's
 * scope. The public, documented `useAuth()` hook (plus `register`/`login`
 * request functions) is implemented in Task 1.8.
 */
export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuthContext must be used within an AuthProvider");
  }
  return ctx;
}
