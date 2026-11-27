import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard, createColumn, createCard, inviteMember } from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS, MEMBER_CREDENTIALS } from "../fixtures/env";

// Requirement 3: Owner Journey — Card Assignee Management

test("owner assigns and unassigns a card to a board member", async ({
  ownerPage,
  request,
  cleanupBoard,
}) => {
  const { token: ownerToken } = await apiLogin(request, OWNER_CREDENTIALS);
  const { userId: memberId } = await apiLogin(request, MEMBER_CREDENTIALS);

  const board = await createTestBoard(request, ownerToken, uniqueName("Board"));
  cleanupBoard(board, ownerToken);
  await inviteMember(request, ownerToken, board, MEMBER_CREDENTIALS.email, "member");
  const column = await createColumn(request, ownerToken, board, uniqueName("Column"));
  const card = await createCard(request, ownerToken, column, uniqueName("Card"));

  await ownerPage.goto(`/boards/${board.id}`);
  await ownerPage.getByTestId(`card-open-button-${card.id}`).click();
  await expect(ownerPage.getByTestId("card-detail-dialog")).toBeVisible();

  await ownerPage.getByTestId("card-assignee-select").selectOption(memberId);
  await expect(ownerPage.getByTestId("card-assignee-select")).toHaveValue(memberId);
  await expect(ownerPage.getByTestId(`card-assignee-badge-${card.id}`)).toBeVisible();

  await ownerPage.getByTestId("card-assignee-select").selectOption("");
  await expect(ownerPage.getByTestId(`card-assignee-badge-${card.id}`)).toHaveCount(0);
});
