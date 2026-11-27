import path from "path";
import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard, createColumn, createCard } from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS } from "../fixtures/env";

// Requirement 16: Attachment Management

const SAMPLE_FILE = path.resolve(__dirname, "../support/files/sample-attachment.txt");

test("owner uploads and deletes an attachment, and an over-size file is blocked", async ({
  ownerPage,
  request,
  cleanupBoard,
}) => {
  const { token } = await apiLogin(request, OWNER_CREDENTIALS);
  const board = await createTestBoard(request, token, uniqueName("Board"));
  cleanupBoard(board, token);
  const column = await createColumn(request, token, board, uniqueName("Column"));
  const card = await createCard(request, token, column, uniqueName("Card"));

  await ownerPage.goto(`/boards/${board.id}`);
  await ownerPage.getByTestId(`card-open-button-${card.id}`).click();

  // Over-size file (just over 10 MB) is blocked client-side
  await ownerPage.getByTestId("attachment-file-input").setInputFiles({
    name: "too-big.bin",
    mimeType: "application/octet-stream",
    buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
  });
  await expect(ownerPage.getByTestId("attachment-upload-error")).toHaveText(
    "File must be at most 10 MB."
  );

  // A real upload under the limit succeeds
  await ownerPage.getByTestId("attachment-file-input").setInputFiles(SAMPLE_FILE);
  const attachmentItem = ownerPage
    .getByTestId(/^attachment-item-/)
    .filter({ hasText: "sample-attachment.txt" });
  await expect(attachmentItem).toBeVisible();

  // Delete it, with a confirmation prompt
  await attachmentItem.getByRole("button", { name: "Delete" }).click();
  const dialog = ownerPage.getByTestId("confirm-dialog");
  await expect(dialog).toContainText("sample-attachment.txt");
  await dialog.getByTestId("confirm-dialog-confirm-button").click();
  await expect(attachmentItem).toHaveCount(0);
});
