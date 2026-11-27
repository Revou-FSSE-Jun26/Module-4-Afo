"use client";

/**
 * `LoginForm` — Requirement 2. Renders only; field state, validation, and
 * submit logic live in `useLoginForm` (`frontend.md` Component Structure #6).
 */

import { BaseButton } from "../shared/BaseButton";
import { BaseInput } from "../shared/BaseInput";
import { useLoginForm } from "../../hooks/useLoginForm";

export function LoginForm() {
  const {
    email,
    setEmail,
    password,
    setPassword,
    fieldErrors,
    formError,
    isSubmitting,
    handleSubmit,
  } = useLoginForm();

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {formError && (
        <p data-testid="login-form-error" className="text-sm text-destructive">
          {formError}
        </p>
      )}
      <BaseInput
        id="email"
        label="Email"
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={fieldErrors.email}
        autoComplete="email"
        data-testid="login-email-input"
      />
      <BaseInput
        id="password"
        label="Password"
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={fieldErrors.password}
        autoComplete="current-password"
        data-testid="login-password-input"
      />
      <BaseButton
        type="submit"
        disabled={isSubmitting}
        className="mt-2"
        data-testid="login-submit-button"
      >
        {isSubmitting ? "Logging in..." : "Log in"}
      </BaseButton>
    </form>
  );
}
