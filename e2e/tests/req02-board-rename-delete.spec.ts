import { test, expect } from "../fixtures/auth";
import { uniqueName } from "../fixtures/testData";

// Requirement 2: Owner Journey — Board Rename and Delete

test("owner creates, renames, and deletes a board", async ({ ownerPage }) => {
  const boardName = uniqueName("Board");
  const renamedName = uniqueName("Board Renamed");

  await ownerPage.goto("/");
  await ownerPage.getByTestId("create-board-name-input").fill(boardName);
  await ownerPage.getByTestId("create-board-submit-button").click();

  // Creating a board navigates straight to its own page.
  await expect(ownerPage).toHaveURL(/\/boards\/.+/);
  const boardId = ownerPage.url().split("/boards/")[1];
  await expect(ownerPage.getByRole("heading", { level: 1 })).toHaveText(boardName);

  await ownerPage.goto("/");
  await expect(ownerPage.getByTestId(`board-list-item-${boardId}`)).toHaveText(boardName);

  // Rename: valid name
  await ownerPage.goto(`/boards/${boardId}`);
  await ownerPage.getByTestId("board-rename-button").click();
  await ownerPage.getByTestId("board-rename-input").fill(renamedName);
  await ownerPage.getByTestId("board-rename-save-button").click();
  await expect(ownerPage.getByRole("heading", { level: 1 })).toHaveText(renamedName);

  await ownerPage.goto("/");
  await expect(ownerPage.getByTestId(`board-list-item-${boardId}`)).toHaveText(renamedName);

  // Rename: empty name rejected, displayed name stays unchanged
  await ownerPage.goto(`/boards/${boardId}`);
  await ownerPage.getByTestId("board-rename-button").click();
  await ownerPage.getByTestId("board-rename-input").fill("");
  await ownerPage.getByTestId("board-rename-save-button").click();
  await expect(ownerPage.getByText("Name must be 1-100 characters.")).toBeVisible();
  await ownerPage.getByTestId("board-rename-cancel-button").click();
  await expect(ownerPage.getByRole("heading", { level: 1 })).toHaveText(renamedName);

  // Delete, with a confirmation prompt naming the board
  await ownerPage.getByTestId("board-delete-button").click();
  const dialog = ownerPage.getByTestId("confirm-dialog");
  await expect(dialog).toContainText(renamedName);
  await ownerPage.getByTestId("confirm-dialog-confirm-button").click();

  await expect(ownerPage).toHaveURL("/");
  await expect(ownerPage.getByTestId(`board-list-item-${boardId}`)).toHaveCount(0);

  // Navigating directly to the deleted board's URL no longer renders its content
  await ownerPage.goto(`/boards/${boardId}`);
  await expect(ownerPage.getByTestId("board-rename-button")).toHaveCount(0);
});
