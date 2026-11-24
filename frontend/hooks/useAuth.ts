"use client";

/**
 * `useAuth` — Requirements 1, 2, 19.
 *
 * Exposes the current Session (`user`/`token`/`isHydrating`) plus the
 * `register`/`login`/`changePassword` request functions that talk to the
 * backend's `users` blueprint (Auth_Service — `POST /api/auth/register`,
 * `POST /api/auth/login`, `PATCH /api/auth/password`) and establish the
 * Session via `AuthContext`'s `login()` primitive (Task 1.7) on
 * register/login success.
 */

import { useAuthContext } from "../context/AuthContext";
import { apiRequest } from "../utils/apiClient";
import type { User } from "../types/auth";

export interface RegisterData {
  email: string;
  password: string;
  name: string;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface ChangePasswordData {
  current_password: string;
  new_password: string;
}

interface LoginResponse {
  token: string;
  id: string;
  email: string;
  name: string;
}

export function useAuth() {
  const { user, token, isHydrating, login: establishSession, logout } = useAuthContext();

  /**
   * Logs in with `data` and, on success, establishes the Session (stores
   * the returned token + User identity via `AuthContext.login()`).
   * Requirement 2.1. Lets any `ApiError` thrown by `apiRequest` propagate
   * to the caller (e.g. `LoginForm`) to be mapped to UI.
   */
  async function login(data: LoginData): Promise<User> {
    const { token: nextToken, ...nextUser } = await apiRequest<LoginResponse>(
      "/api/auth/login",
      { method: "POST", body: data }
    );
    establishSession(nextUser, nextToken);
    return nextUser;
  }

  /**
   * Registers a new User with `data`. The register endpoint returns no
   * token (it only creates the User), but Requirement 1.1 requires that a
   * successful registration also "establish a Session for the newly
   * created User" — so, once registration succeeds, this immediately
   * calls `login()` with the same credentials to obtain a token and
   * persist the Session, giving callers (e.g. `RegisterForm`) a single
   * function that both registers and logs in. Lets any `ApiError` thrown
   * by either request propagate to the caller.
   */
  async function register(data: RegisterData): Promise<User> {
    await apiRequest<User>("/api/auth/register", {
      method: "POST",
      body: data,
    });
    return login({ email: data.email, password: data.password });
  }

  /**
   * Changes the authenticated User's password (Requirement 19.4-19.7).
   * Lets any `ApiError` thrown by `apiRequest` propagate to the caller
   * (`ChangePasswordForm`) — in particular `AUTHENTICATION_FAILED` for a
   * wrong `current_password`, shown inline rather than via the login
   * page's hardcoded message (see `utils/errorMessages.ts`).
   */
  async function changePassword(data: ChangePasswordData): Promise<User> {
    return apiRequest<User>("/api/auth/password", {
      method: "PATCH",
      token,
      body: data,
    });
  }

  return { user, token, isHydrating, login, register, changePassword, logout };
}
