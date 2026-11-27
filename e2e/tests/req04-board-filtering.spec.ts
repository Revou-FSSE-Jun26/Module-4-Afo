import { test, expect } from "../fixtures/auth";
import {
  apiLogin,
  createTestBoard,
  createColumn,
  createCard,
  createLabel,
  assignLabel,
  assignCard,
} from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS } from "../fixtures/env";

// Requirement 4: Owner Journey — Board Filtering

test("owner filters a board's cards by member, due date, and label", async ({
  ownerPage,
  request,
  cleanupBoard,
}) => {
  const { token, userId: ownerId } = await apiLogin(request, OWNER_CREDENTIALS);

  const board = await createTestBoard(request, token, uniqueName("Board"));
  cleanupBoard(board, token);
  const column = await createColumn(request, token, board, uniqueName("Column"));

  const assignedCard = await createCard(request, token, column, uniqueName("Assigned Card"));
  await assignCard(request, token, assignedCard, ownerId);
  const unassignedCard = await createCard(request, token, column, uniqueName("Unassigned Card"));
  const overdueCard = await createCard(request, token, column, uniqueName("Overdue Card"), {
    due_date: "2020-01-01",
  });
  const label = await createLabel(request, token, board, uniqueName("Label"), "blue");
  const labeledCard = await createCard(request, token, column, uniqueName("Labeled Card"));
  await assignLabel(request, token, labeledCard, label.id);

  await ownerPage.goto(`/boards/${board.id}`);
  await expect(ownerPage.getByTestId(`card-item-${assignedCard.id}`)).toBeVisible();
  await expect(ownerPage.getByTestId(`card-item-${unassignedCard.id}`)).toBeVisible();
  await expect(ownerPage.getByTestId(`card-item-${overdueCard.id}`)).toBeVisible();
  await expect(ownerPage.getByTestId(`card-item-${labeledCard.id}`)).toBeVisible();

  await ownerPage.getByTestId("filter-trigger-button").click();

  // Member: "Assigned to me"
  await ownerPage.getByTestId("filter-member-assigned-to-me").check();
  await expect(ownerPage.getByTestId(`card-item-${assignedCard.id}`)).toBeVisible();
  await expect(ownerPage.getByTestId(`card-item-${unassignedCard.id}`)).toHaveCount(0);
  await expect(ownerPage.getByTestId(`card-item-${overdueCard.id}`)).toHaveCount(0);
  await expect(ownerPage.getByTestId(`card-item-${labeledCard.id}`)).toHaveCount(0);
  await ownerPage.getByTestId("filter-member-assigned-to-me").uncheck();

  // Due date: "Overdue"
  await ownerPage.getByTestId("filter-duedate-overdue").check();
  await expect(ownerPage.getByTestId(`card-item-${overdueCard.id}`)).toBeVisible();
  await expect(ownerPage.getByTestId(`card-item-${assignedCard.id}`)).toHaveCount(0);
  await ownerPage.getByTestId("filter-duedate-overdue").uncheck();

  // Label
  await ownerPage.getByTestId(`filter-label-${label.id}`).check();
  await expect(ownerPage.getByTestId(`card-item-${labeledCard.id}`)).toBeVisible();
  await expect(ownerPage.getByTestId(`card-item-${assignedCard.id}`)).toHaveCount(0);

  await expect(ownerPage.getByTestId("filter-active-count")).toHaveText("1");

  // Clear filters restores every Card
  await ownerPage.getByTestId("filter-clear-button").click();
  await expect(ownerPage.getByTestId(`card-item-${assignedCard.id}`)).toBeVisible();
  await expect(ownerPage.getByTestId(`card-item-${unassignedCard.id}`)).toBeVisible();
  await expect(ownerPage.getByTestId(`card-item-${overdueCard.id}`)).toBeVisible();
  await expect(ownerPage.getByTestId(`card-item-${labeledCard.id}`)).toBeVisible();
  await expect(ownerPage.getByTestId("filter-active-count")).toHaveCount(0);
});
