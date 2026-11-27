import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard, createColumn, createCard, inviteMember } from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS, MEMBER_CREDENTIALS } from "../fixtures/env";

// Requirement 6: Multi-Actor Journey — Card Assignment Notification (Owner
// triggers, Member receives)
//
// Unlike Requirement 5, AC2 explicitly requires the badge to update
// "without that context reloading the page" — i.e. via the real 30s
// polling interval (`useNotificationPolling`), not a fresh mount. This
// test therefore waits out a real poll cycle instead of reloading, so its
// own timeout is extended well past 30s.

test("member is notified when the owner assigns a card to them", async ({
  ownerPage,
  memberPage,
  request,
  cleanupBoard,
}) => {
  test.setTimeout(60_000);

  const { token: ownerToken } = await apiLogin(request, OWNER_CREDENTIALS);
  const { userId: memberId } = await apiLogin(request, MEMBER_CREDENTIALS);

  const board = await createTestBoard(request, ownerToken, uniqueName("Board"));
  cleanupBoard(board, ownerToken);
  await inviteMember(request, ownerToken, board, MEMBER_CREDENTIALS.email, "member");
  const column = await createColumn(request, ownerToken, board, uniqueName("Column"));
  const card = await createCard(request, ownerToken, column, uniqueName("Card"));

  // Member's context is already mounted (and already polled once) before
  // the trigger, via the `memberPage` fixture's own login.
  await memberPage.goto("/");

  await ownerPage.goto(`/boards/${board.id}`);
  await ownerPage.getByTestId(`card-open-button-${card.id}`).click();
  await ownerPage.getByTestId("card-assignee-select").selectOption(memberId);
  await expect(ownerPage.getByTestId("card-assignee-select")).toHaveValue(memberId);

  // No reload here — the badge must update from the live polling timer.
  await expect(memberPage.getByTestId("notification-badge-count")).toBeVisible({
    timeout: 35_000,
  });

  await memberPage.getByTestId("notification-bell-button").click();
  const panel = memberPage.getByTestId("notification-panel");
  await expect(panel).toBeVisible();
  const notificationRow = panel.getByText(new RegExp(card.title));
  await expect(notificationRow).toBeVisible();

  await notificationRow.click();
  await expect(memberPage).toHaveURL(new RegExp(`/boards/${board.id}`));
});
