import { test, expect } from "../fixtures/auth";
import { apiLogin, createTestBoard, createColumn, createCard, inviteMember } from "../fixtures/apiSetup";
import { uniqueName } from "../fixtures/testData";
import { OWNER_CREDENTIALS, MEMBER_CREDENTIALS } from "../fixtures/env";

// Requirement 5: Multi-Actor Journey — Notifications (Member triggers, Owner receives)
//
// Trigger: the Member Test User assigns the shared Card to the Owner Test
// User via the Assignee control (`notify_card_assigned`, backend
// `notifications/service.py`) — one of the two trigger forms Requirement
// 5.2 names ("assigns that Card to the Owner Test User (or adds a Comment
// on it)"). Unlike Requirement 6, this Requirement's wording does not
// require observing the live 30s poll, so the Owner's context reloads
// after the trigger for a fast, reliable check.

test("owner is notified when the member assigns a card to them", async ({
  ownerPage,
  memberPage,
  request,
  cleanupBoard,
}) => {
  const { token: ownerToken, userId: ownerId } = await apiLogin(request, OWNER_CREDENTIALS);

  const board = await createTestBoard(request, ownerToken, uniqueName("Board"));
  cleanupBoard(board, ownerToken);
  await inviteMember(request, ownerToken, board, MEMBER_CREDENTIALS.email, "member");
  const column = await createColumn(request, ownerToken, board, uniqueName("Column"));
  const card = await createCard(request, ownerToken, column, uniqueName("Card"));

  await memberPage.goto(`/boards/${board.id}`);
  await memberPage.getByTestId(`card-open-button-${card.id}`).click();
  await memberPage.getByTestId("card-assignee-select").selectOption(ownerId);
  await expect(memberPage.getByTestId("card-assignee-select")).toHaveValue(ownerId);

  // The Owner's unread badge is asserted by presence (>0), not an exact
  // count: the shared dev database can carry unread Notifications from
  // other runs/Journeys, so this Journey's own proof is finding its own
  // uniquely-titled Card's Notification, not the raw badge number.
  await ownerPage.reload();
  await expect(ownerPage.getByTestId("notification-badge-count")).toBeVisible();

  await ownerPage.getByTestId("notification-bell-button").click();
  const panel = ownerPage.getByTestId("notification-panel");
  await expect(panel).toBeVisible();
  const notificationRow = panel.getByText(new RegExp(card.title));
  await expect(notificationRow).toBeVisible();

  await notificationRow.click();
  await expect(ownerPage).toHaveURL(new RegExp(`/boards/${board.id}`));
});
