import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard, createColumn, createCard } from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS } from "../fixtures/env";

// Requirement 13: Label Management and Assignment

test("owner creates a label, toggles it on a card, and deletes it", async ({
  ownerPage,
  request,
  cleanupBoard,
}) => {
  const { token } = await apiLogin(request, OWNER_CREDENTIALS);
  const board = await createTestBoard(request, token, uniqueName("Board"));
  cleanupBoard(board, token);
  const column = await createColumn(request, token, board, uniqueName("Column"));
  const card = await createCard(request, token, column, uniqueName("Card"));
  const labelName = uniqueName("Label");

  await ownerPage.goto(`/boards/${board.id}`);
  await ownerPage.getByTestId(`card-open-button-${card.id}`).click();

  // Create the Label from the Card Detail View's Label popover. Saving
  // returns to the popover's list view with the popover still open
  // (`useCardLabelPicker.handleSaveEditor` -> `backToList()`), so the new
  // Label's toggle is immediately reachable with no extra click.
  await ownerPage.getByTestId("label-picker-trigger-button").click();
  await ownerPage.getByTestId("label-create-button").click();
  await ownerPage.getByTestId("label-editor-name-input").fill(labelName);
  await ownerPage.getByTestId("label-editor-color-blue").click();
  await ownerPage.getByTestId("label-editor-save-button").click();

  // Toggle it on — visible on the Card in both the detail view and the
  // Column's Card list (the latter still rendered behind the open modal).
  const toggleCheckbox = ownerPage.getByRole("checkbox", { name: `Toggle label: ${labelName}` });
  await toggleCheckbox.check();
  await expect(ownerPage.getByTestId("card-detail-dialog")).toContainText(labelName);
  await expect(ownerPage.getByTestId(`card-item-${card.id}`)).toBeVisible();

  // Toggle it off. Checked with the popover closed first: while it's
  // open, the Label's name is still legitimately present in the
  // popover's own always-shown list (toggled or not), which would make
  // a "dialog doesn't contain the name" check meaningless.
  await toggleCheckbox.uncheck();
  await ownerPage.getByTestId("label-picker-trigger-button").click(); // closes the popover only
  await expect(ownerPage.getByTestId("card-detail-dialog")).not.toContainText(labelName);

  // Delete the Label entirely
  await ownerPage.getByTestId("label-picker-trigger-button").click(); // reopen
  await ownerPage.getByRole("button", { name: `Edit label: ${labelName}` }).click();
  await ownerPage.getByTestId("label-editor-delete-button").click();
  const dialog = ownerPage.getByTestId("confirm-dialog");
  await expect(dialog).toContainText("Delete this label?");
  await dialog.getByTestId("confirm-dialog-confirm-button").click();

  await expect(ownerPage.getByText(labelName)).toHaveCount(0);
});
