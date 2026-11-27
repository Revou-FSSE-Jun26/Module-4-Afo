import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard } from "../fixtures/apiSetup";
import { uniqueName, UUID_RE } from "../fixtures/testData";
import { OWNER_CREDENTIALS } from "../fixtures/env";

// Requirement 12: Column Management (Create, Rename, Delete)

test("owner creates, renames, and deletes a column", async ({
  ownerPage,
  request,
  cleanupBoard,
}) => {
  const { token } = await apiLogin(request, OWNER_CREDENTIALS);
  const board = await createTestBoard(request, token, uniqueName("Board"));
  cleanupBoard(board, token);
  const columnName = uniqueName("Column");
  const renamedName = uniqueName("Column Renamed");
  const cardTitle = uniqueName("Card");

  await ownerPage.goto(`/boards/${board.id}`);

  // Create
  await ownerPage.getByTestId("add-column-input").fill(columnName);
  await ownerPage.getByTestId("add-column-submit-button").click();
  const columnByName = ownerPage.getByTestId(new RegExp(`^column-${UUID_RE}$`)).filter({
    hasText: columnName,
  });
  await expect(columnByName).toBeVisible();

  // Resolve the new Column's own id once, up front — its rename form
  // replaces the heading text with an input, so a text-filtered locator
  // would stop matching anything the moment that happens.
  const columnTestId = await columnByName.getAttribute("data-testid");
  const columnId = columnTestId!.replace("column-", "");
  const column = ownerPage.getByTestId(`column-${columnId}`);

  // Empty/whitespace-only name rejected
  await ownerPage.getByTestId("add-column-input").fill("   ");
  await ownerPage.getByTestId("add-column-submit-button").click();
  await expect(ownerPage.getByText("Name must be 1-255 characters.")).toBeVisible();

  // Rename
  await ownerPage.getByTestId(`column-rename-button-${columnId}`).click();
  await ownerPage.getByTestId(`column-rename-input-${columnId}`).fill(renamedName);
  await ownerPage.getByTestId(`column-rename-save-button-${columnId}`).click();
  await expect(column).toContainText(renamedName);

  // Add a Card, then delete the Column (warns its Cards will also be deleted)
  await ownerPage.getByTestId(`column-add-card-input-${columnId}`).fill(cardTitle);
  await ownerPage.getByTestId(`column-add-card-submit-button-${columnId}`).click();
  await expect(column).toContainText(cardTitle);

  await ownerPage.getByTestId(`column-delete-button-${columnId}`).click();
  const dialog = ownerPage.getByTestId("confirm-dialog");
  await expect(dialog).toContainText("will also be deleted");
  await dialog.getByTestId("confirm-dialog-confirm-button").click();

  await expect(column).toHaveCount(0);
  await expect(ownerPage.getByText(cardTitle)).toHaveCount(0);
});
