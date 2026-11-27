import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard, createColumn, createCard, moveCard } from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS } from "../fixtures/env";

// Requirement 7: Owner Journey — Card Move Across Columns and Refresh
// Persistence
//
// The move itself is performed via the backend's move endpoint directly
// (design.md's sanctioned fallback), not a simulated drag or keyboard
// gesture: `@dnd-kit`'s default keyboard sensor only reorders within one
// `SortableContext`, and each Column is its own, so there is no
// in-the-browser cross-Column keyboard sequence to drive here. This
// Requirement cares about the move's outcome and persistence, which this
// still verifies entirely through the UI (render before/after a reload).

test("a card moved to another column still shows there after a page refresh", async ({
  ownerPage,
  request,
  cleanupBoard,
}) => {
  const { token } = await apiLogin(request, OWNER_CREDENTIALS);

  const board = await createTestBoard(request, token, uniqueName("Board"));
  cleanupBoard(board, token);
  const firstColumn = await createColumn(request, token, board, uniqueName("First Column"));
  const secondColumn = await createColumn(request, token, board, uniqueName("Second Column"));
  const card = await createCard(request, token, firstColumn, uniqueName("Card"));

  await ownerPage.goto(`/boards/${board.id}`);
  await expect(
    ownerPage.getByTestId(`column-${firstColumn.id}`).getByTestId(`card-item-${card.id}`)
  ).toBeVisible();

  await moveCard(request, token, card, secondColumn.id, 0);

  await ownerPage.reload();
  await expect(
    ownerPage.getByTestId(`column-${secondColumn.id}`).getByTestId(`card-item-${card.id}`)
  ).toBeVisible();
  await expect(
    ownerPage.getByTestId(`column-${firstColumn.id}`).getByTestId(`card-item-${card.id}`)
  ).toHaveCount(0);

  // Confirms the move was actually persisted server-side, not just a
  // client-only render: a second, independent reload still agrees.
  await ownerPage.reload();
  await expect(
    ownerPage.getByTestId(`column-${secondColumn.id}`).getByTestId(`card-item-${card.id}`)
  ).toBeVisible();
});
