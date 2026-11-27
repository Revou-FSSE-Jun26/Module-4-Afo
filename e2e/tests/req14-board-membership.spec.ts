import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard } from "../fixtures/apiSetup";
import { uniqueEmail, uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS, MEMBER_CREDENTIALS } from "../fixtures/env";

// Requirement 14: Board Membership Management
// (AC5, the sole-remaining-owner conflict scenario, was dropped —
// `MemberPanel.tsx` never renders a role-select/remove control for an
// owner row at all, so there is nothing to click to trigger it.)

test("owner invites, role-changes, and removes a member", async ({
  ownerPage,
  request,
  cleanupBoard,
}) => {
  const { token } = await apiLogin(request, OWNER_CREDENTIALS);
  const board = await createTestBoard(request, token, uniqueName("Board"));
  cleanupBoard(board, token);

  await ownerPage.goto(`/boards/${board.id}`);
  await ownerPage.getByTestId("board-members-toggle-button").click();

  // Invite with an email that has no matching registered account
  const unregisteredEmail = uniqueEmail();
  await ownerPage.getByTestId("invite-email-input").fill(unregisteredEmail);
  await ownerPage.getByTestId("invite-submit-button").click();
  await expect(ownerPage.getByTestId("invite-form-error")).toHaveText(
    "No registered user with this email."
  );

  // Invite the Member Test User
  await ownerPage.getByTestId("invite-email-input").fill(MEMBER_CREDENTIALS.email);
  await ownerPage.getByTestId("invite-submit-button").click();
  const { userId: memberId } = await apiLogin(request, MEMBER_CREDENTIALS);
  const memberRow = ownerPage.getByTestId(`member-item-${memberId}`);
  await expect(memberRow).toBeVisible();
  await expect(memberRow.getByTestId(`member-role-select-${memberId}`)).toHaveValue("member");

  // Change their Role to viewer
  await memberRow.getByTestId(`member-role-select-${memberId}`).selectOption("viewer");
  await expect(memberRow.getByTestId(`member-role-select-${memberId}`)).toHaveValue("viewer");

  // Remove them, with a confirmation prompt naming them (by display name,
  // not email — captured from the row itself rather than assumed)
  const memberName = await memberRow.locator("p").first().innerText();
  await memberRow.getByTestId(`member-remove-button-${memberId}`).click();
  await expect(ownerPage.getByTestId("confirm-dialog")).toContainText(memberName);
  await ownerPage.getByTestId("confirm-dialog-confirm-button").click();
  await expect(ownerPage.getByTestId(`member-item-${memberId}`)).toHaveCount(0);
});
