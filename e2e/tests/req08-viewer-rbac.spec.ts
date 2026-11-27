import { test, expect } from "../fixtures/auth";
import {
  apiLogin,
  createTestBoard,
  createColumn,
  createCard,
  createLabel,
  assignLabel,
  inviteMember,
} from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS, VIEWER_CREDENTIALS } from "../fixtures/env";

// Requirement 8: Viewer Journey — Role-Based Access Control

test("a viewer sees mutating controls nowhere, but existing content read-only", async ({
  viewerPage,
  request,
  cleanupBoard,
}) => {
  const { token } = await apiLogin(request, OWNER_CREDENTIALS);

  const board = await createTestBoard(request, token, uniqueName("Board"));
  cleanupBoard(board, token);
  await inviteMember(request, token, board, VIEWER_CREDENTIALS.email, "viewer");
  const column = await createColumn(request, token, board, uniqueName("Column"));
  const card = await createCard(request, token, column, uniqueName("Card"));
  const label = await createLabel(request, token, board, uniqueName("Label"), "green");
  await assignLabel(request, token, card, label.id);

  await viewerPage.goto(`/boards/${board.id}`);

  // Board-level mutating controls
  await expect(viewerPage.getByTestId("board-rename-button")).toHaveCount(0);
  await expect(viewerPage.getByTestId("board-delete-button")).toHaveCount(0);
  await expect(viewerPage.getByTestId("add-column-input")).toHaveCount(0);
  await expect(viewerPage.getByTestId(`column-add-card-input-${column.id}`)).toHaveCount(0);
  await expect(viewerPage.getByTestId(`column-drag-handle-${column.id}`)).toHaveCount(0);
  await expect(viewerPage.getByTestId(`card-drag-handle-${card.id}`)).toHaveCount(0);

  // Card Detail View: read-only content, no mutating controls
  await viewerPage.getByTestId(`card-open-button-${card.id}`).click();
  await expect(viewerPage.getByTestId("card-detail-dialog")).toBeVisible();
  await expect(viewerPage.getByTestId("label-picker-trigger-button")).toHaveCount(0);
  await expect(viewerPage.getByTestId("comment-input")).toHaveCount(0);
  await expect(viewerPage.getByTestId("card-assignee-select")).toHaveCount(0);
  await expect(viewerPage.getByTestId("card-detail-edit-button")).toHaveCount(0);
  await expect(viewerPage.getByTestId("card-detail-delete-button")).toHaveCount(0);

  // Existing Label is still rendered, just not toggleable
  await expect(viewerPage.getByTestId("card-detail-dialog")).toContainText(label.name);
});
