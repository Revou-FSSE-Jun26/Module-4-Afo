"use client";

/**
 * `RegisterForm` — Requirement 1. Renders only; fields, password-visibility
 * toggle, validation, and submit logic live in `useRegisterForm`
 * (`frontend.md` Component Structure #6).
 */

import { BaseButton } from "../shared/BaseButton";
import { BaseInput } from "../shared/BaseInput";
import { useRegisterForm } from "../../hooks/useRegisterForm";

export function RegisterForm() {
  const {
    name,
    setName,
    email,
    setEmail,
    password,
    setPassword,
    isPasswordVisible,
    togglePasswordVisibility,
    fieldErrors,
    isSubmitting,
    handleSubmit,
  } = useRegisterForm();

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <BaseInput
        id="name"
        label="Name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={fieldErrors.name}
        autoComplete="name"
        data-testid="register-name-input"
      />
      <BaseInput
        id="email"
        label="Email"
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={fieldErrors.email}
        autoComplete="email"
        data-testid="register-email-input"
      />
      <div className="flex flex-col gap-1">
        <BaseInput
          id="password"
          label="Password"
          type={isPasswordVisible ? "text" : "password"}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
          autoComplete="new-password"
          data-testid="register-password-input"
        />
        <button
          type="button"
          onClick={togglePasswordVisibility}
          className="self-start text-sm text-muted-foreground hover:text-foreground"
        >
          {isPasswordVisible ? "Hide password" : "Show password"}
        </button>
      </div>
      <BaseButton
        type="submit"
        disabled={isSubmitting}
        className="mt-2"
        data-testid="register-submit-button"
      >
        {isSubmitting ? "Creating account..." : "Create account"}
      </BaseButton>
    </form>
  );
}
