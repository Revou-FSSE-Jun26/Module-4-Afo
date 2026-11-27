import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard, createColumn, createCard, addComment } from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS } from "../fixtures/env";

// Requirement 15: Global Search

test("owner searches for a card and a comment, and sees no-results for a miss", async ({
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
  await addComment(request, token, card, commentBody);

  await ownerPage.goto(`/boards/${board.id}`);

  // Search for the Card's unique title
  await ownerPage.getByTestId("search-input").fill(card.title);
  await expect(ownerPage.getByTestId(`search-result-card-${card.id}`)).toContainText(card.title);

  // Search for the Comment's unique text, then navigate to it
  await ownerPage.getByTestId("search-input").fill(commentBody);
  const commentResult = ownerPage.getByTestId(/^search-result-comment-/);
  await expect(commentResult).toContainText(commentBody);
  await commentResult.click();
  await expect(ownerPage).toHaveURL(new RegExp(`/boards/${board.id}`));
  await expect(ownerPage.getByTestId("card-detail-dialog")).toBeVisible();

  // Query matching nothing
  await ownerPage.getByTestId("search-input").fill("zzz-definitely-no-match-zzz");
  await expect(ownerPage.getByTestId("search-no-results")).toBeVisible();
});
