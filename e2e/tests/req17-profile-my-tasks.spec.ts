import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard, createColumn, createCard, assignCard } from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS } from "../fixtures/env";

// Requirement 17: User Profile Page and My Tasks Page

test("owner updates their profile and sees their assigned card on My Tasks", async ({
  ownerPage,
  request,
  cleanupBoard,
}) => {
  const { token, userId: ownerId } = await apiLogin(request, OWNER_CREDENTIALS);

  // --- Profile ---
  await ownerPage.goto("/profile");
  await expect(ownerPage.getByTestId("profile-email-input")).toHaveValue(OWNER_CREDENTIALS.email);
  const originalName = await ownerPage.getByTestId("profile-name-input").inputValue();

  const newName = uniqueName("Owner Name");
  await ownerPage.getByTestId("profile-name-input").fill(newName);
  await ownerPage.getByTestId("profile-submit-button").click();
  await expect(ownerPage.getByRole("status").filter({ hasText: "Profile updated." })).toBeVisible();
  await expect(ownerPage.getByTestId("account-menu-button")).toHaveText(newName);

  // Restore the original name so later runs aren't affected.
  await ownerPage.getByTestId("profile-name-input").fill(originalName);
  await ownerPage.getByTestId("profile-submit-button").click();
  await expect(ownerPage.getByTestId("account-menu-button")).toHaveText(originalName);

  // --- My Tasks ---
  const board = await createTestBoard(request, token, uniqueName("Board"));
  cleanupBoard(board, token);
  const column = await createColumn(request, token, board, uniqueName("Column"));
  const card = await createCard(request, token, column, uniqueName("Card"));
  await assignCard(request, token, card, ownerId);

  await ownerPage.goto("/my-tasks");
  const group = ownerPage.getByTestId(`my-tasks-group-${board.id}`);
  await expect(group).toContainText(board.name);
  const taskCard = ownerPage.getByTestId(`my-tasks-card-${card.id}`);
  await expect(taskCard).toContainText(card.title);

  await taskCard.click();
  await expect(ownerPage).toHaveURL(new RegExp(`/boards/${board.id}`));
  await expect(ownerPage.getByTestId("card-detail-dialog")).toBeVisible();
});
