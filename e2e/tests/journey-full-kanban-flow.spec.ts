import { test as base, expect } from "@playwright/test";
import { apiLogin } from "../fixtures/apiSetup";
import type { TestBoard, TestColumn } from "../fixtures/apiSetup";
import { deleteBoard } from "../fixtures/apiSetup";
import { dragElementTo } from "../fixtures/dragAndDrop";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS } from "../fixtures/env";

// Full Kanban User Journey (not tied to a single numbered Requirement in
// `.kiro/specs/playwright-test/requirements.md`): one continuous 8-step
// session covering login, board/column/card creation, a real mouse drag,
// a comment, logout, and a post-logout protected-route check — the same
// sequence a real user would move through in one sitting, rather than
// the isolated per-feature Journeys the rest of this suite already
// covers individually (Requirements 1, 2, 7, 9, 11, 12).
//
// Deliberately uses the raw `page`/`request` fixtures instead of
// `../fixtures/auth`'s `ownerPage`: login is this Journey's own first
// step, not a precondition to hide inside a fixture.

base("owner logs in, builds a board, drags a card, comments, logs out, and loses access", async ({
  page,
  request,
}) => {
  const boardName = uniqueName("Journey Board");
  const firstColumnName = uniqueName("To Do");
  const secondColumnName = uniqueName("Done");
  const cardTitle = uniqueName("Journey Card");
  const commentBody = uniqueName("Journey comment");

  let board: TestBoard | undefined;
  let ownerToken: string | undefined;

  try {
    // 1. Log in
    await page.goto("/login");
    await page.getByTestId("login-email-input").fill(OWNER_CREDENTIALS.email);
    await page.getByTestId("login-password-input").fill(OWNER_CREDENTIALS.password);
    await page.getByTestId("login-submit-button").click();
    await expect(page).toHaveURL("/");

    // 2. Create a board
    await page.getByTestId("create-board-name-input").fill(boardName);
    await page.getByTestId("create-board-submit-button").click();
    await expect(page).toHaveURL(/\/boards\/.+/);
    const boardId = page.url().split("/boards/")[1];
    board = { id: boardId, name: boardName };

    // Cleanup needs a token; grabbed now rather than threaded through
    // every step below. Not one of the 8 Journey steps itself — this
    // Journey builds its board entirely through the UI.
    ({ token: ownerToken } = await apiLogin(request, OWNER_CREDENTIALS));

    // 3. Create columns (two, so the drag step below has a destination
    // to drop into)
    const [firstColumnResponse] = await Promise.all([
      page.waitForResponse(
        (resp) => /\/api\/boards\/[^/]+\/columns$/.test(resp.url()) && resp.request().method() === "POST"
      ),
      page.getByTestId("add-column-input").fill(firstColumnName).then(() =>
        page.getByTestId("add-column-submit-button").click()
      ),
    ]);
    const firstColumn: TestColumn = {
      ...(await firstColumnResponse.json()).data,
      boardId,
    };
    await expect(page.getByTestId(`column-${firstColumn.id}`)).toContainText(firstColumnName);

    const [secondColumnResponse] = await Promise.all([
      page.waitForResponse(
        (resp) => /\/api\/boards\/[^/]+\/columns$/.test(resp.url()) && resp.request().method() === "POST"
      ),
      page.getByTestId("add-column-input").fill(secondColumnName).then(() =>
        page.getByTestId("add-column-submit-button").click()
      ),
    ]);
    const secondColumn: TestColumn = {
      ...(await secondColumnResponse.json()).data,
      boardId,
    };
    await expect(page.getByTestId(`column-${secondColumn.id}`)).toContainText(secondColumnName);

    // An anchor Card in the destination Column gives the drag step a
    // visible drop target with its own `data-testid` — the empty-Column
    // drop zone has none of its own (see `req07-card-move-persistence
    // .spec.ts`'s drag test for the same scaffolding). Added through the
    // UI, not the API: this page's Board state was loaded once on step
    // 2's navigation and never refetched, so an API-only Card (as
    // `req07`'s own test uses) would never appear in it — it's still
    // drop-target scaffolding, not a Journey step itself.
    const [anchorResponse] = await Promise.all([
      page.waitForResponse(
        (resp) =>
          /\/api\/boards\/[^/]+\/columns\/[^/]+\/cards$/.test(resp.url()) &&
          resp.request().method() === "POST"
      ),
      page
        .getByTestId(`column-add-card-input-${secondColumn.id}`)
        .fill(uniqueName("Anchor"))
        .then(() => page.getByTestId(`column-add-card-submit-button-${secondColumn.id}`).click()),
    ]);
    const anchorCard: { id: string } = { id: (await anchorResponse.json()).data.id };

    // 4. Create a card
    const [cardResponse] = await Promise.all([
      page.waitForResponse(
        (resp) =>
          /\/api\/boards\/[^/]+\/columns\/[^/]+\/cards$/.test(resp.url()) &&
          resp.request().method() === "POST"
      ),
      page
        .getByTestId(`column-add-card-input-${firstColumn.id}`)
        .fill(cardTitle)
        .then(() => page.getByTestId(`column-add-card-submit-button-${firstColumn.id}`).click()),
    ]);
    const cardId = (await cardResponse.json()).data.id as string;
    await expect(
      page.getByTestId(`column-${firstColumn.id}`).getByTestId(`card-item-${cardId}`)
    ).toBeVisible();

    // 5. Drag the card into the other column
    await dragElementTo(page, `card-drag-handle-${cardId}`, `card-item-${anchorCard.id}`);
    await expect(
      page.getByTestId(`column-${secondColumn.id}`).getByTestId(`card-item-${cardId}`)
    ).toBeVisible();
    await expect(
      page.getByTestId(`column-${firstColumn.id}`).getByTestId(`card-item-${cardId}`)
    ).toHaveCount(0);

    // 6. Comment on the card
    await page.getByTestId(`card-open-button-${cardId}`).click();
    await page.getByTestId("comment-input").fill(commentBody);
    await page.getByTestId("comment-submit-button").click();
    await expect(page.getByTestId("card-detail-dialog")).toContainText(commentBody);
    await page.getByTestId("card-detail-close-button").click();

    // 7. Log out
    //
    // `.first()`: reaching this Board page via client-side navigation
    // (the `router.push` after step 2's board creation, rather than a
    // full `page.goto`) leaves two `<header>`/`<main>` trees mounted at
    // once — reproduced independently of this Journey and tied to the
    // dev server's own "Could not validate that a segment in your UI
    // has instant navigation" warning for this route (visible in this
    // suite's `webServer` log) — so the page-chrome's singleton
    // `account-menu-logout-item` briefly resolves to two, functionally
    // identical buttons instead of one. Worth a closer look outside this
    // test suite; harmless to work around here since either one logs out
    // the same session.
    await page.getByTestId("account-menu-logout-item").first().click();
    await expect(page).toHaveURL("/login");
    const session = await page.evaluate(() => localStorage.getItem("revotask_session"));
    expect(session).toBeNull();

    // 8. Protected routes are out of reach without a session
    await page.goto(`/boards/${boardId}`);
    await expect(page).toHaveURL("/login");
    await page.goto("/my-tasks");
    await expect(page).toHaveURL("/login");
  } finally {
    if (board && ownerToken) {
      await deleteBoard(request, ownerToken, board).catch(() => {});
    }
  }
});
