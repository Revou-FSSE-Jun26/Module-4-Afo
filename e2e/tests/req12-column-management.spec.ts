import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard } from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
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

  // Create. `createColumn` renders an optimistic placeholder Column under
  // a client-generated temp id (a real UUID, so it would also match
  // `UUID_RE`) before the server confirms it under its real id — on
  // confirmation the Column's `id` changes, which (keyed by `column.id`)
  // unmounts that placeholder's DOM node rather than updating it in
  // place. Locally that swap finishes before the next Playwright action
  // ever looks at it; against a deployed target the round trip is slow
  // enough that a locator resolved against the placeholder's id can be
  // mid-click when it gets detached. Reading the confirmed id straight
  // off the create response sidesteps the placeholder entirely.
  const [createResponse] = await Promise.all([
    ownerPage.waitForResponse(
      (resp) => /\/api\/boards\/[^/]+\/columns$/.test(resp.url()) && resp.request().method() === "POST"
    ),
    ownerPage.getByTestId("add-column-input").fill(columnName).then(() =>
      ownerPage.getByTestId("add-column-submit-button").click()
    ),
  ]);
  const { data: createdColumn } = await createResponse.json();
  const columnId = createdColumn.id as string;
  const column = ownerPage.getByTestId(`column-${columnId}`);
  await expect(column).toContainText(columnName);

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
