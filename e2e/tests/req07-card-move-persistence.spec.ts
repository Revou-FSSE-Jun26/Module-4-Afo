import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard, createColumn, createCard, moveCard } from "../fixtures/apiSetup";
import { dragElementTo } from "../fixtures/dragAndDrop";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS } from "../fixtures/env";

// Requirement 7: Owner Journey — Card Move Across Columns and Refresh
// Persistence
//
// The first test below drives the move via the backend's move endpoint
// directly (design.md's sanctioned fallback), not a simulated drag or
// keyboard gesture: `@dnd-kit`'s default keyboard sensor only reorders
// within one `SortableContext`, and each Column is its own, so there is
// no in-the-browser cross-Column keyboard sequence to drive here. This
// Requirement cares about the move's outcome and persistence, which this
// still verifies entirely through the UI (render before/after a reload).
//
// The second test drives the same move with a real mouse-drag gesture
// instead (`dragElementTo`, `../fixtures/dragAndDrop.ts`), covering the
// actual drag *interaction* the first test deliberately leaves to the
// keyboard/API fallback. It's additional, not a replacement: the first
// test stays the reliable, gesture-independent check that the move
// persists; this one additionally confirms the mouse-drag gesture itself
// still drives that same move end to end.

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

test("a card dragged with the mouse into another column moves there and survives a refresh", async ({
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
  // An existing Card in the target Column gives the drag a visible,
  // in-viewport drop target with its own `data-testid` — the empty-
  // Column drop zone (`useBoardColumn.ts`'s `setDropZoneNodeRef`) has
  // none of its own to drop onto directly.
  const anchorCard = await createCard(request, token, secondColumn, uniqueName("Anchor"));

  await ownerPage.goto(`/boards/${board.id}`);
  await expect(
    ownerPage.getByTestId(`column-${firstColumn.id}`).getByTestId(`card-item-${card.id}`)
  ).toBeVisible();

  await dragElementTo(ownerPage, `card-drag-handle-${card.id}`, `card-item-${anchorCard.id}`);

  await expect(
    ownerPage.getByTestId(`column-${secondColumn.id}`).getByTestId(`card-item-${card.id}`)
  ).toBeVisible();
  await expect(
    ownerPage.getByTestId(`column-${firstColumn.id}`).getByTestId(`card-item-${card.id}`)
  ).toHaveCount(0);

  await ownerPage.reload();
  await expect(
    ownerPage.getByTestId(`column-${secondColumn.id}`).getByTestId(`card-item-${card.id}`)
  ).toBeVisible();
});
