import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard, createColumn, createCard } from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS } from "../fixtures/env";

// Requirement 11: Comment Add and Delete with Refresh Persistence

test("a comment survives a refresh when added, and stays gone when deleted", async ({
  ownerPage,
  request,
  cleanupBoard,
}) => {
  const { token } = await apiLogin(request, OWNER_CREDENTIALS);

  const board = await createTestBoard(request, token, uniqueName("Board"));
  cleanupBoard(board, token);
  const column = await createColumn(request, token, board, uniqueName("Column"));
  const card = await createCard(request, token, column, uniqueName("Card"));
  const commentBody = uniqueName("Comment body");

  await ownerPage.goto(`/boards/${board.id}`);
  await ownerPage.getByTestId(`card-open-button-${card.id}`).click();

  await ownerPage.getByTestId("comment-input").fill(commentBody);
  await ownerPage.getByTestId("comment-submit-button").click();
  await expect(ownerPage.getByTestId("card-detail-dialog")).toContainText(commentBody);

  await ownerPage.reload();
  await ownerPage.getByTestId(`card-open-button-${card.id}`).click();
  await expect(ownerPage.getByTestId("card-detail-dialog")).toContainText(commentBody);

  const commentItem = ownerPage.getByTestId(/^comment-item-/).filter({ hasText: commentBody });
  await commentItem.getByRole("button", { name: "Delete" }).click();
  await expect(ownerPage.getByTestId("confirm-dialog")).toContainText("Delete this comment?");
  await ownerPage.getByTestId("confirm-dialog-confirm-button").click();
  await expect(ownerPage.getByTestId("card-detail-dialog")).not.toContainText(commentBody);

  await ownerPage.reload();
  await ownerPage.getByTestId(`card-open-button-${card.id}`).click();
  await expect(ownerPage.getByTestId("card-detail-dialog")).not.toContainText(commentBody);
});
