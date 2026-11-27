import { test, expect } from "../fixtures/auth";

// Requirement 9: Logout and Route Protection

test("logout clears the session and protected routes stay out of reach without one", async ({
  ownerPage,
}) => {
  // Already logged in (AUTH Precondition) and on the Board Dashboard.
  await ownerPage.goto("/login");
  await expect(ownerPage).toHaveURL("/");

  await ownerPage.getByTestId("account-menu-logout-item").click();
  await expect(ownerPage).toHaveURL("/login");

  const session = await ownerPage.evaluate(() => localStorage.getItem("revotask_session"));
  expect(session).toBeNull();

  await ownerPage.goto("/");
  await expect(ownerPage).toHaveURL("/login");

  await ownerPage.goto("/my-tasks");
  await expect(ownerPage).toHaveURL("/login");
});
