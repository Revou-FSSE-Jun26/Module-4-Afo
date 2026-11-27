import { test as base, expect } from "@playwright/test";
import { uniqueEmail, uniqueName } from "../fixtures/testData";

// Requirement 10: Registration and First Login
//
// Does not use the `ownerPage`/`memberPage`/`viewerPage` fixtures: this
// Journey's own actor is a brand-new, never-before-seen account, not one
// of the three seeded Test Users.

base("a new visitor registers and lands on the Board Dashboard without a separate login", async ({
  page,
}) => {
  const email = uniqueEmail();
  const name = uniqueName("New User");
  const password = "TestPassword123!";

  await page.goto("/register");

  // Invalid submission is blocked first. The email value here
  // ("test@localhost") deliberately passes the native `type="email"`
  // input's own HTML5 constraint (which has no dot-in-domain requirement
  // and would otherwise silently swallow the click — no `submit` event
  // at all — before React's handleSubmit ever runs) while still failing
  // the app's own stricter `EMAIL_PATTERN` (which requires a dot).
  await page.getByTestId("register-name-input").fill("");
  await page.getByTestId("register-email-input").fill("test@localhost");
  await page.getByTestId("register-password-input").fill("short");
  await page.getByTestId("register-submit-button").click();
  await expect(page.getByText("Name must be 1-100 characters.")).toBeVisible();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page.getByText("Password must be 8-128 characters.")).toBeVisible();
  await expect(page).toHaveURL("/register");

  // Valid submission registers and logs straight in
  await page.getByTestId("register-name-input").fill(name);
  await page.getByTestId("register-email-input").fill(email);
  await page.getByTestId("register-password-input").fill(password);
  await page.getByTestId("register-submit-button").click();

  await expect(page).toHaveURL("/");

  // Reloading restores the Session without requiring login again
  await page.reload();
  await expect(page).toHaveURL("/");
  await expect(page.getByTestId("account-menu-button")).toBeVisible();
});
